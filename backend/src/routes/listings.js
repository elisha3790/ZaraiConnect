const router = require('express').Router();
const { z } = require('zod');
const { Listing, Bid } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { images, fileUrl } = require('../middleware/upload');
const { HttpError, validate } = require('../utils/http');
const { cropById, districtById, GRADES } = require('../data/crops');
const ml = require('../services/mlClient');
const { notify } = require('../services/notify');
const { emitToListing, emitToUser } = require('../socket');
const { mapPoint, savedPoint } = require('../data/listingLocations');

// Contact details (email, phone) are shared only after a bid is accepted.
const FARMER_FIELDS = 'name username district createdAt';
const MAP_PAGE_SIZE = 200;
const MAP_FARMER = { $lookup: {
  from: 'users', localField: 'farmer', foreignField: '_id', as: 'farmer',
  pipeline: [{ $project: { name: 1, district: 1 } }],
} };

function serialize(listing, viewer) {
  const l = listing.toObject ? listing.toObject() : listing;
  const crop = cropById[l.crop];
  const point = savedPoint(l.location);
  return {
    ...l,
    id: l._id,
    cropName: crop ? { en: crop.en, ur: crop.ur } : { en: l.crop, ur: l.crop },
    districtName: districtById[l.district] ? { en: districtById[l.district].en, ur: districtById[l.district].ur } : null,
    lat: point?.lat,
    lng: point?.lng,
    isOwner: viewer ? String(l.farmer?._id || l.farmer) === String(viewer._id) : false,
  };
}

async function attachAiPrice(listing) {
  const p = await ml.tryPredictPrice({
    crop: listing.crop,
    grade: listing.grade,
    quantity: listing.quantity,
    district: listing.district,
    month: new Date().getMonth() + 1,
  });
  if (p) listing.aiPrice = { predicted: p.predicted, low: p.low, high: p.high, model: p.model };
  return listing;
}

const coordinate = (limit) => z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : value;
}, z.number().min(-limit).max(limit)).optional();

const pointFields = { lat: coordinate(90), lng: coordinate(180) };
const pointError = {
  path: ['lat'],
  message: 'Enter both latitude and longitude for a real pickup location, or leave both blank',
};
const pairedPoint = ({ lat, lng }) => (lat === undefined && lng === undefined)
  || (lat !== undefined && lng !== undefined && (lat !== 0 || lng !== 0));

const listingFields = {
  crop: z.string().refine((c) => cropById[c], 'Unknown crop'),
  grade: z.enum(GRADES).default('B'),
  quantity: z.coerce.number().min(1, 'Quantity must be at least 1 maund'),
  askingPrice: z.coerce.number().min(1, 'Price must be at least PKR 1'),
  description: z.string().max(1000).default(''),
  district: z.string().refine((d) => districtById[d], 'Unknown district'),
  ...pointFields,
};

// ---- Browse --------------------------------------------------------------------------------
router.get('/', requireAuth, async (req, res) => {
  const q = validate(
    z.object({
      crop: z.string().optional(),
      category: z.string().optional(),
      district: z.string().optional(),
      minPrice: z.coerce.number().optional(),
      maxPrice: z.coerce.number().optional(),
      sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }),
    req.query
  );
  const filter = { status: 'active' };
  if (q.crop) filter.crop = q.crop;
  if (q.category) filter.category = q.category;
  if (q.district) filter.district = q.district;
  if (q.minPrice || q.maxPrice) {
    filter.askingPrice = {};
    if (q.minPrice) filter.askingPrice.$gte = q.minPrice;
    if (q.maxPrice) filter.askingPrice.$lte = q.maxPrice;
  }
  const sort = { newest: { createdAt: -1 }, price_asc: { askingPrice: 1 }, price_desc: { askingPrice: -1 } }[q.sort];
  const [items, total] = await Promise.all([
    Listing.find(filter).sort(sort).skip((q.page - 1) * q.limit).limit(q.limit).populate('farmer', FARMER_FIELDS),
    Listing.countDocuments(filter),
  ]);
  res.json({ items: items.map((l) => serialize(l, req.user)), total, page: q.page, pages: Math.ceil(total / q.limit) });
});

// Keep the radius search as the API default. The full map can also browse all active locations.
router.get('/nearby', requireAuth, async (req, res) => {
  const q = validate(
    z.object({
      ...pointFields,
      scope: z.enum(['nearby', 'all']).default('nearby'),
      page: z.coerce.number().int().min(1).max(100000).default(1),
      radiusKm: z.coerce.number().min(1).max(1000).default(100),
      crop: z.string().optional(),
    }).refine((input) => input.scope === 'all' || (input.lat !== undefined && input.lng !== undefined),
      { path: ['lat'], message: 'Nearby search requires latitude and longitude' }),
    req.query
  );
  const query = { status: 'active' };
  if (q.crop) query.crop = q.crop;
  const stages = q.scope === 'all' ? [{ $match: query }, { $sort: { _id: 1 } }] : [
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [q.lng, q.lat] },
        distanceField: 'distanceMeters',
        maxDistance: q.radiusKm * 1000,
        query,
        key: 'location',
        spherical: true,
      },
    },
    { $sort: { distanceMeters: 1, _id: 1 } },
  ];
  const rows = await Listing.aggregate([
    ...stages,
    { $skip: (q.page - 1) * MAP_PAGE_SIZE },
    { $limit: MAP_PAGE_SIZE + 1 },
    MAP_FARMER,
    { $set: { farmer: { $first: '$farmer' } } },
  ]);
  const items = rows.slice(0, MAP_PAGE_SIZE).flatMap((l) => {
    const point = mapPoint(l);
    if (q.scope === 'nearby' && !point) return [];
    const farmer = l.farmer && { _id: l.farmer._id, name: l.farmer.name, district: l.farmer.district };
    return [{
      ...serialize({ ...l, farmer }, req.user),
      location: point ? l.location : undefined,
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
      locationAvailable: Boolean(point),
      ...(point && Number.isFinite(l.distanceMeters) ? { distanceKm: Math.round(l.distanceMeters / 100) / 10 } : {}),
    }];
  });
  res.json({ items, hasMore: rows.length > MAP_PAGE_SIZE });
});

router.get('/mine', requireAuth, requireRole('farmer'), async (req, res) => {
  const items = await Listing.find({ farmer: req.user._id }).sort({ createdAt: -1 });
  res.json({ items: items.map((l) => serialize(l, req.user)) });
});

router.get('/:id', requireAuth, async (req, res) => {
  const listing = await Listing.findById(req.params.id).populate('farmer', FARMER_FIELDS);
  if (!listing) throw new HttpError(404, 'Listing not found');
  if (!listing.aiPrice?.predicted && listing.status === 'active') {
    await attachAiPrice(listing);
    if (listing.aiPrice?.predicted) await Listing.updateOne({ _id: listing._id }, { aiPrice: listing.aiPrice });
  }
  res.json({ listing: serialize(listing, req.user) });
});

// ---- Farmer actions ------------------------------------------------------------------------
router.post('/', requireAuth, requireRole('farmer'), images.array('images', 6), async (req, res) => {
  const listing = await createListing(req.user, req.body, (req.files || []).map(fileUrl));
  res.status(201).json({ listing: serialize(listing, req.user) });
});

async function createListing(user, input, photos = [], id) {
  const body = validate(z.object(listingFields).refine(pairedPoint, pointError), input);
  if (id) {
    const existing = await Listing.findOne({ _id: id, farmer: user._id });
    if (existing) return existing;
  }
  const listing = new Listing({
    ...(id ? { _id: id } : {}),
    farmer: user._id,
    crop: body.crop,
    category: cropById[body.crop].category,
    grade: body.grade,
    quantity: body.quantity,
    askingPrice: body.askingPrice,
    description: body.description,
    district: body.district,
    images: photos,
    ...(body.lat === undefined ? {} : { location: { type: 'Point', coordinates: [body.lng, body.lat] }, locationSource: 'seller' }),
  });
  await attachAiPrice(listing);
  try {
    return await listing.save();
  } catch (err) {
    if (id && err.code === 11000) {
      const existing = await Listing.findOne({ _id: id, farmer: user._id });
      if (existing) return existing;
    }
    throw err;
  }
}

router.patch('/:id', requireAuth, requireRole('farmer'), images.array('images', 6), async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, farmer: req.user._id });
  if (!listing) throw new HttpError(404, 'Listing not found');
  if (listing.status !== 'active') throw new HttpError(409, 'Only active listings can be edited');
  const body = validate(
    z.object({
      quantity: listingFields.quantity.optional(),
      askingPrice: listingFields.askingPrice.optional(),
      grade: z.enum(GRADES).optional(),
      description: z.string().max(1000).optional(),
    }),
    req.body
  );
  Object.assign(listing, body);
  if (req.files?.length) listing.images = [...listing.images, ...req.files.map(fileUrl)].slice(0, 6);
  if (body.quantity || body.grade) await attachAiPrice(listing);
  await listing.save();
  emitToListing(listing._id, 'listing:updated', { id: String(listing._id) });
  res.json({ listing: serialize(listing, req.user) });
});

router.delete('/:id', requireAuth, requireRole('farmer', 'admin'), async (req, res) => {
  const filter = { _id: req.params.id };
  if (req.user.role === 'farmer') filter.farmer = req.user._id;
  const listing = await Listing.findOne(filter);
  if (!listing) throw new HttpError(404, 'Listing not found');
  if (listing.status === 'sold') throw new HttpError(409, 'A sold listing cannot be closed');
  listing.status = 'closed';
  await listing.save();

  const pending = await Bid.find({ listing: listing._id, status: 'pending' });
  await Bid.updateMany({ listing: listing._id, status: 'pending' }, { status: 'rejected' });
  for (const b of pending) {
    emitToUser(b.buyer, 'bid:updated', { id: String(b._id), status: 'rejected' });
    await notify(b.buyer, 'listing_closed', {
      title: { en: 'Listing closed', ur: 'اشتہار بند کر دیا گیا' },
      body: { en: 'The farmer closed a listing you bid on.', ur: 'کسان نے وہ اشتہار بند کر دیا جس پر آپ نے بولی لگائی تھی۔' },
      data: { listingId: String(listing._id) },
    });
  }
  emitToListing(listing._id, 'listing:updated', { id: String(listing._id), status: 'closed' });
  res.json({ listing: serialize(listing, req.user) });
});

module.exports = { router, serialize, createListing };

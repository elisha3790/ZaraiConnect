/* Real-time bidding: buyers bid on listings, farmers accept or reject; accepting opens an escrow order. */
const router = require('express').Router();
const { z } = require('zod');
const { Listing, Bid, User } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { HttpError, validate } = require('../utils/http');
const { cropById } = require('../data/crops');
const { notify } = require('../services/notify');
const { emitToListing, emitToUser } = require('../socket');
const escrow = require('../services/escrow');

const crop = (id) => cropById[id] || { en: id, ur: id };

function serializeBid(b, viewer) {
  const o = b.toObject ? b.toObject() : b;
  return { ...o, id: o._id, isMine: viewer ? String(o.buyer?._id || o.buyer) === String(viewer._id) : false };
}

// Place a bid, or raise your existing pending bid on the same listing.
router.post('/listings/:id/bids', requireAuth, requireRole('buyer'), async (req, res) => {
  const body = validate(
    z.object({
      pricePerUnit: z.coerce.number().min(1, 'Enter your price per maund (at least PKR 1)'),
      quantity: z.coerce.number().min(1, 'Quantity must be at least 1 maund').optional(),
      message: z.string().max(500).optional(),
    }),
    req.body
  );
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new HttpError(404, 'Listing not found');
  if (listing.status !== 'active') throw new HttpError(409, 'This listing is no longer accepting bids');
  const quantity = body.quantity ?? listing.quantity;
  if (quantity > listing.quantity) throw new HttpError(400, `Only ${listing.quantity} maund available`);

  let bid = await Bid.findOne({ listing: listing._id, buyer: req.user._id, status: 'pending' });
  const isNew = !bid;
  if (bid) Object.assign(bid, { pricePerUnit: body.pricePerUnit, quantity, message: body.message ?? bid.message });
  else bid = new Bid({ listing: listing._id, buyer: req.user._id, pricePerUnit: body.pricePerUnit, quantity, message: body.message });
  await bid.save();

  const top = await Bid.findOne({ listing: listing._id, status: 'pending' }).sort({ pricePerUnit: -1 });
  listing.highestBid = top?.pricePerUnit || 0;
  listing.bidCount = await Bid.countDocuments({ listing: listing._id, status: { $in: ['pending', 'accepted'] } });
  await listing.save();

  await bid.populate('buyer', 'name district');
  const payload = { listingId: String(listing._id), bid: serializeBid(bid), highestBid: listing.highestBid, bidCount: listing.bidCount };
  emitToListing(listing._id, 'bid:new', payload);
  emitToUser(listing.farmer, 'bid:new', payload);
  const c = crop(listing.crop);
  await notify(listing.farmer, 'bid_new', {
    title: { en: isNew ? 'New bid received' : 'Bid raised', ur: isNew ? 'نئی بولی موصول ہوئی' : 'بولی بڑھا دی گئی' },
    body: {
      en: `${req.user.name} bid PKR ${body.pricePerUnit}/maund for ${quantity} maund ${c.en}.`,
      ur: `${req.user.name} نے ${quantity} من ${c.ur} کے لیے ${body.pricePerUnit} روپے فی من کی بولی لگائی ہے۔`,
    },
    data: { listingId: String(listing._id), bidId: String(bid._id) },
  });
  res.status(isNew ? 201 : 200).json({ bid: serializeBid(bid, req.user) });
});

// Farmer sees all bids on their listing; a buyer sees only their own.
router.get('/listings/:id/bids', requireAuth, async (req, res) => {
  const listing = await Listing.findById(req.params.id);
  if (!listing) throw new HttpError(404, 'Listing not found');
  const isOwner = String(listing.farmer) === String(req.user._id);
  const filter = { listing: listing._id };
  if (!isOwner && req.user.role !== 'admin') filter.buyer = req.user._id;
  const bids = await Bid.find(filter).sort({ pricePerUnit: -1, createdAt: 1 }).populate('buyer', 'name district');
  res.json({ items: bids.map((b) => serializeBid(b, req.user)) });
});

router.get('/bids/mine', requireAuth, requireRole('buyer'), async (req, res) => {
  const bids = await Bid.find({ buyer: req.user._id })
    .sort({ updatedAt: -1 })
    .populate({ path: 'listing', select: 'crop quantity askingPrice images district status highestBid farmer' });
  res.json({ items: bids.map((b) => serializeBid(b, req.user)) });
});

async function loadOwnBid(req) {
  const bid = await Bid.findById(req.params.id);
  if (!bid) throw new HttpError(404, 'Bid not found');
  const listing = await Listing.findById(bid.listing);
  if (!listing || String(listing.farmer) !== String(req.user._id)) throw new HttpError(403, 'Not your listing');
  if (bid.status !== 'pending') throw new HttpError(409, `Bid is already ${bid.status}`);
  return { bid, listing };
}

router.post('/bids/:id/accept', requireAuth, requireRole('farmer'), async (req, res) => {
  const { bid, listing } = await loadOwnBid(req);

  // Atomically take the listing off the market so two accepts can't both succeed.
  const claimed = await Listing.findOneAndUpdate(
    { _id: listing._id, status: 'active' },
    { $set: { status: 'sold', acceptedBid: bid._id } },
    { returnDocument: 'after' }
  );
  if (!claimed) throw new HttpError(409, 'This listing has already been sold or closed');

  // The buyer may have withdrawn the bid a moment ago; accept it only if it is still pending.
  const accepted = await Bid.updateOne({ _id: bid._id, status: 'pending' }, { $set: { status: 'accepted' } });
  if (!accepted.modifiedCount) {
    await Listing.updateOne({ _id: listing._id, acceptedBid: bid._id }, { $set: { status: 'active' }, $unset: { acceptedBid: 1 } });
    throw new HttpError(409, 'This bid was withdrawn. Refresh to see the current bids.');
  }
  bid.status = 'accepted';
  const losers = await Bid.find({ listing: listing._id, status: 'pending' });
  await Bid.updateMany({ listing: listing._id, status: 'pending' }, { status: 'rejected' });

  const order = await escrow.createOrderFromBid(bid, claimed);
  const buyer = await User.findById(bid.buyer);
  const c = crop(listing.crop);

  await notify(bid.buyer, 'bid_accepted', {
    title: { en: 'Your bid was accepted!', ur: 'آپ کی بولی قبول ہو گئی!' },
    body: {
      en: `Pay PKR ${order.amount} into escrow to confirm ${bid.quantity} maund ${c.en}. Farmer: ${req.user.name}, ${req.user.phone || req.user.email}.`,
      ur: `${bid.quantity} من ${c.ur} کی تصدیق کے لیے ${order.amount} روپے ایسکرو میں جمع کرائیں۔ کسان: ${req.user.name}، ${req.user.phone || req.user.email}۔`,
    },
    data: { orderId: String(order._id), listingId: String(listing._id) },
  });
  for (const l of losers) {
    emitToUser(l.buyer, 'bid:updated', { id: String(l._id), status: 'rejected' });
    await notify(l.buyer, 'bid_rejected', {
      title: { en: 'Listing sold to another buyer', ur: 'فصل کسی اور خریدار کو فروخت ہو گئی' },
      body: { en: `The ${c.en} listing you bid on was sold.`, ur: `جس ${c.ur} پر آپ نے بولی لگائی تھی وہ فروخت ہو گئی۔` },
      data: { listingId: String(listing._id) },
    });
  }
  emitToListing(listing._id, 'listing:updated', { id: String(listing._id), status: 'sold' });
  res.json({
    bid: serializeBid(bid, req.user),
    order,
    buyerContact: { name: buyer?.name, username: buyer?.username, email: buyer?.email, phone: buyer?.phone },
  });
});

router.post('/bids/:id/reject', requireAuth, requireRole('farmer'), async (req, res) => {
  const { bid, listing } = await loadOwnBid(req);
  bid.status = 'rejected';
  await bid.save();
  const top = await Bid.findOne({ listing: listing._id, status: 'pending' }).sort({ pricePerUnit: -1 });
  listing.highestBid = top?.pricePerUnit || 0;
  listing.bidCount = await Bid.countDocuments({ listing: listing._id, status: { $in: ['pending', 'accepted'] } });
  await listing.save();
  emitToUser(bid.buyer, 'bid:updated', { id: String(bid._id), status: 'rejected' });
  await notify(bid.buyer, 'bid_rejected', {
    title: { en: 'Bid rejected', ur: 'بولی مسترد' },
    body: { en: 'The farmer rejected your bid. You can place a higher bid.', ur: 'کسان نے آپ کی بولی مسترد کر دی۔ آپ زیادہ بولی لگا سکتے ہیں۔' },
    data: { listingId: String(listing._id) },
  });
  res.json({ bid: serializeBid(bid, req.user) });
});

router.post('/bids/:id/withdraw', requireAuth, requireRole('buyer'), async (req, res) => {
  const bid = await Bid.findOne({ _id: req.params.id, buyer: req.user._id });
  if (!bid) throw new HttpError(404, 'Bid not found');
  if (bid.status !== 'pending') throw new HttpError(409, `Bid is already ${bid.status}`);
  bid.status = 'withdrawn';
  await bid.save();
  const listing = await Listing.findById(bid.listing);
  const top = await Bid.findOne({ listing: bid.listing, status: 'pending' }).sort({ pricePerUnit: -1 });
  listing.highestBid = top?.pricePerUnit || 0;
  listing.bidCount = await Bid.countDocuments({ listing: bid.listing, status: { $in: ['pending', 'accepted'] } });
  await listing.save();
  emitToListing(listing._id, 'listing:updated', { id: String(listing._id) });
  res.json({ bid: serializeBid(bid, req.user) });
});

module.exports = router;

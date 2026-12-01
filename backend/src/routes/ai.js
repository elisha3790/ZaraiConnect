/* Disease detection, price prediction and weather. */
const router = require('express').Router();
const path = require('path');
const { z } = require('zod');
const { DiseaseScan } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { images, fileUrl, UPLOAD_DIR } = require('../middleware/upload');
const { HttpError, validate } = require('../utils/http');
const { TREATMENTS } = require('../data/treatments');
const { cropById, districtById, GRADES } = require('../data/crops');
const ml = require('../services/mlClient');
const { getWeather } = require('../services/weather');

const MIN_CONFIDENCE = 0.5;
const MIN_CONFIDENCE_GAP = 0.15;

router.post('/disease/detect', requireAuth, images.single('image'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach a photo of the leaf');
  const crop = typeof req.body.crop === 'string' ? req.body.crop : undefined;
  const prediction = await ml.predictDisease(path.join(UPLOAD_DIR, req.file.filename), crop);
  const confidence = prediction.raw_confidence ?? prediction.confidence;
  const confident = confidence >= MIN_CONFIDENCE
    && prediction.confidence - (prediction.top[1]?.confidence ?? 0) >= MIN_CONFIDENCE_GAP;
  const top = prediction.top
    .filter((candidate) => candidate.confidence > 0)
    .map(({ label, confidence, raw_confidence }) => ({
      label,
      confidence: raw_confidence ?? confidence,
      name: TREATMENTS[label]?.name || { en: label, ur: label },
    }));

  const scan = await DiseaseScan.create({
    user: req.user._id,
    image: fileUrl(req.file),
    label: prediction.label,
    crop: prediction.label.split('__')[0],
    confidence,
    top,
  });

  const treatment = confident ? TREATMENTS[prediction.label] || null : null;
  res.json({
    scanId: scan._id,
    image: scan.image,
    label: prediction.label,
    confidence,
    top,
    confident,
    treatment,
    message: confident
      ? null
      : {
          en: 'The model is uncertain. Check that the selected crop is correct and retake a clear close-up of one affected leaf in daylight. If symptoms are spreading, ask your local agriculture extension officer.',
          ur: 'ماڈل کو نتیجے پر یقین نہیں۔ درست فصل منتخب کریں اور دن کی روشنی میں ایک متاثرہ پتے کی واضح تصویر قریب سے لیں۔ علامات پھیل رہی ہوں تو محکمہ زراعت کے مقامی افسر سے رجوع کریں۔',
        },
    model: prediction.model,
  });
});

router.get('/disease/history', requireAuth, async (req, res) => {
  const scans = await DiseaseScan.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ items: scans.map((s) => ({ ...s.toObject(), name: TREATMENTS[s.label]?.name || null })) });
});

router.get('/disease/treatments', requireAuth, (_req, res) => res.json({ items: Object.values(TREATMENTS) }));

router.post('/price/predict', requireAuth, async (req, res) => {
  const body = validate(
    z.object({
      crop: z.string().refine((c) => cropById[c], 'Unknown crop'),
      grade: z.enum(GRADES).default('B'),
      quantity: z.coerce.number().positive(),
      quantityUnit: z.enum(['maund', 'kg']).default('maund'),
      district: z.string().refine((d) => districtById[d], 'Unknown district'),
      month: z.coerce.number().int().min(1).max(12).default(new Date().getMonth() + 1),
    }),
    req.body
  );
  // Convert kg to maund (1 maund = 40 kg) for ML model compatibility
  const qtyInMaund = body.quantityUnit === 'kg' ? body.quantity / 40 : body.quantity;
  const predictBody = {
    crop: body.crop,
    grade: body.grade,
    quantity: qtyInMaund,
    district: body.district,
    month: body.month,
  };
  const p = await ml.predictPrice(predictBody);
  // ML model predicts total price for the given quantity in maund
  const totalPrice = p.predicted || 0;
  // If user entered kg, also show per-kg rate for reference
  const pricePerKg = qtyInMaund > 0 ? totalPrice / (qtyInMaund * 40) : 0;
  res.json({
    ...p,
    input: { ...body, quantity: body.quantityUnit === 'kg' ? `${body.quantity} kg` : `${body.quantity} maund` },
    unit: body.quantityUnit === 'kg'
      ? 'PKR per kg (converted from maund for model)'
      : 'PKR per maund (40 kg)',
    totalPrice,
    pricePerKg: pricePerKg > 0 ? Math.round(pricePerKg) : null,
    showPricePerKg: body.quantityUnit === 'kg',
  });
});

router.get('/weather', requireAuth, async (req, res) => {
  const q = validate(z.object({ lat: z.coerce.number().optional(), lng: z.coerce.number().optional(), district: z.string().optional() }), req.query);
  let { lat, lng } = q;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const asked = districtById[q.district];
    const home = districtById[req.user.district];
    const coords = req.user.location?.coordinates;
    if (asked) ({ lat, lng } = asked);
    else if (coords?.length) [lng, lat] = coords;
    else if (home) ({ lat, lng } = home);
    else throw new HttpError(400, 'Location is required');
  }
  res.json(await getWeather(lat, lng));
});

module.exports = router;

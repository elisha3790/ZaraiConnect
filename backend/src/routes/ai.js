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

// Below this confidence we ask for a better photo instead of giving a treatment.
const MIN_CONFIDENCE = 0.5;

router.post('/disease/detect', requireAuth, images.single('image'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach a photo of the leaf');
  const crop = typeof req.body.crop === 'string' ? req.body.crop : undefined;
  const prediction = await ml.predictDisease(path.join(UPLOAD_DIR, req.file.filename), crop);

  const scan = await DiseaseScan.create({
    user: req.user._id,
    image: fileUrl(req.file),
    label: prediction.label,
    crop: prediction.label.split('__')[0],
    confidence: prediction.confidence,
    top: prediction.top,
  });

  const confident = prediction.confidence >= MIN_CONFIDENCE;
  const treatment = confident ? TREATMENTS[prediction.label] || null : null;
  res.json({
    scanId: scan._id,
    image: scan.image,
    label: prediction.label,
    confidence: prediction.confidence,
    top: prediction.top.map((t) => ({ ...t, name: TREATMENTS[t.label]?.name || { en: t.label, ur: t.label } })),
    confident,
    treatment,
    message: confident
      ? null
      : {
          en: 'The photo is not clear enough for a confident diagnosis. Take a close photo of one affected leaf in daylight.',
          ur: 'تصویر واضح نہیں۔ دن کی روشنی میں ایک متاثرہ پتے کی قریب سے تصویر لیں۔',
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
      quantity: z.coerce.number().positive().default(100),
      district: z.string().refine((d) => districtById[d], 'Unknown district'),
      month: z.coerce.number().int().min(1).max(12).default(new Date().getMonth() + 1),
    }),
    req.body
  );
  const p = await ml.predictPrice(body);
  res.json({ ...p, input: body, unit: 'PKR per maund (40 kg)' });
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

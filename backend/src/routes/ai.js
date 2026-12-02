/* Disease detection, price prediction and weather. */
const router = require('express').Router();
const { unlink } = require('node:fs/promises');
const { z } = require('zod');
const { DiseaseScan } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { rawImages, fileUrl, backupUploads } = require('../middleware/upload');
const { HttpError, validate } = require('../utils/http');
const { TREATMENTS } = require('../data/treatments');
const { cropById, districtById, GRADES } = require('../data/crops');
const ml = require('../services/mlClient');
const marketPrices = require('../services/marketPrices');
const { getWeather } = require('../services/weather');

const MIN_MODEL_SCORE = 0.60;
const MAIZE_SIGNS = {
  maize__cercospora_leaf_spot: 'rectangular_spots',
  maize__common_rust: 'raised_pustules',
  maize__northern_leaf_blight: 'long_lesions',
  maize__healthy: 'no_visible_signs',
};
const score = z.number().min(0).max(1);
const classifierOutput = z.object({
  // confidence: average score among the chosen crop's classes (what the decision used);
  // raw_confidence: the untouched photo's score across all classes (kept for reference).
  label: z.string(), confidence: score, raw_confidence: score, model: z.string().min(1),
  top: z.array(z.object({ label: z.string(), confidence: score, raw_confidence: score })).min(1).max(3),
  validation: z.object({ method: z.literal('leaf-gate-v1'), crop: z.string().min(1) }),
  healthy_class_supported: z.boolean().optional(),
  stability: z.object({
    views: z.literal(3), matched: z.number().int().min(2).max(3),
    score, required_score: score, passed: z.literal(true),
  }),
});

const scanMessages = {
  confirm_crop: {
    en: 'The model found a possible match. Select the actual crop and scan again before using treatment guidance.',
    ur: 'ماڈل نے ایک ممکنہ مماثلت بتائی ہے۔ علاج کا مشورہ لینے سے پہلے درست فصل منتخب کر کے دوبارہ اسکین کریں۔',
  },
  rice_symptoms_required: {
    en: 'This model cannot assess healthy rice. If there are visible symptoms, confirm that below the crop selector and scan again. If the leaf looks healthy, continue monitoring.',
    ur: 'یہ ماڈل صحت مند دھان کی پہچان نہیں کر سکتا۔ واضح علامات ہوں تو فصل کے انتخاب کے نیچے تصدیق کر کے دوبارہ اسکین کریں۔ پتہ صحت مند لگے تو نگرانی جاری رکھیں۔',
  },
  maize_sign_required: {
    en: 'Select the signs you see on the maize leaf and scan again before opening treatment guidance. Maize leaf diseases can look alike in photos.',
    ur: 'علاج کی رہنمائی سے پہلے مکئی کے پتے پر نظر آنے والی علامات چنیں اور دوبارہ اسکین کریں۔ مکئی کی پتی کی بیماریاں تصویر میں ایک جیسی لگ سکتی ہیں۔',
  },
  maize_sign_mismatch: {
    en: 'The model’s suggestion and your observed leaf signs differ. Check another affected leaf and ask district agricultural extension if the signs are unclear or spreading.',
    ur: 'ماڈل کی تجویز اور آپ کی درج کردہ علامات مختلف ہیں۔ ایک اور متاثرہ پتہ دیکھیں۔ علامات واضح نہ ہوں یا پھیل رہی ہوں تو ضلعی محکمہ زراعت سے پوچھیں۔',
  },
};

function reviewScan(prediction, crop, input) {
  const { label } = prediction;
  if (!crop) return 'confirm_crop';
  if (crop === 'rice' && !prediction.healthy_class_supported && input.symptoms !== 'yes') return 'rice_symptoms_required';
  if (crop === 'maize') {
    if (!input.maizeSign) return 'maize_sign_required';
    if (input.maizeSign !== MAIZE_SIGNS[label]) return 'maize_sign_mismatch';
  }
  return null;
}

router.get('/disease/options', requireAuth, async (_req, res) => {
  const { disease_model: model } = await ml.health();
  if (!model?.loaded || !model.leaf_validation_loaded || !model.labels?.length) {
    throw new HttpError(503, 'Disease detection is temporarily unavailable. Try again shortly.');
  }
  const crops = new Map();
  for (const label of model.labels) {
    const guide = TREATMENTS[label];
    if (!guide) continue;
    crops.set(guide.crop, (crops.get(guide.crop) ?? false) || guide.healthy);
  }
  res.json({ crops: [...crops].map(([id, healthy]) => ({ id, healthy })) });
});

function scanUpload(req, res, next) {
  rawImages.single('image')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'Choose an image no larger than 8 MB'));
    return next(err);
  });
}

router.post('/disease/detect', requireAuth, scanUpload, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach a photo of the leaf');
  let scan;
  try {
    const input = validate(z.object({
      crop: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).optional(),
      symptoms: z.enum(['yes', 'no']).optional(),
      maizeSign: z.enum(Object.values(MAIZE_SIGNS)).optional(),
    }), req.body);
    const crop = ['rice_basmati', 'rice_irri'].includes(input.crop) ? 'rice' : input.crop;
    const response = classifierOutput.safeParse(await ml.predictDisease(req.file.path, crop));
    const prediction = response.data;
    const detectedCrop = prediction?.validation.crop;
    if (!prediction || prediction.top[0].label !== prediction.label
        || (crop && detectedCrop !== crop)
        || prediction.confidence !== prediction.top[0].confidence
        || new Set(prediction.top.map((item) => item.label)).size !== prediction.top.length
        || prediction.top.some(({ label }, i, all) => !Object.hasOwn(TREATMENTS, label)
          || TREATMENTS[label].crop !== detectedCrop || (i > 0 && all[i].confidence > all[i - 1].confidence))) {
      throw new HttpError(502, 'The disease model returned an invalid result. Try again shortly.');
    }

    const { label, confidence, model, stability } = prediction;
    const minimum = TREATMENTS[label].healthy ? 0.8 : MIN_MODEL_SCORE;
    if (stability.score !== confidence || stability.score < minimum || stability.required_score !== minimum) {
      throw new HttpError(502, 'The disease model returned an invalid consistency check. Try again shortly.');
    }
    const reason = reviewScan(prediction, crop, input);
    if (reason === 'rice_symptoms_required') {
      return res.json({
        scanId: null, image: null, label: null, confidence: null, top: [], model, confident: false, reason,
        treatment: null, message: scanMessages[reason],
      });
    }
    const top = prediction.top.filter((item) => item.confidence > 0)
      .map((item) => ({ label: item.label, confidence: item.confidence, name: TREATMENTS[item.label].name }));
    scan = await DiseaseScan.create({
      user: req.user._id, image: fileUrl(req.file), label, crop: TREATMENTS[label].crop, confidence, top,
      ...(reason ? { reviewReason: reason } : {}),
    });
    // Back up only photos that are kept, so rejected scans leave nothing behind.
    await backupUploads([req.file]).catch((error) => console.error('[disease] Could not back up scan photo', error.message));
    res.json({
      scanId: scan._id, image: scan.image, label, confidence, top, model, confident: !reason, reason, stability,
      treatment: reason ? null : TREATMENTS[label], message: reason ? scanMessages[reason] : null,
    });
  } finally {
    if (!scan) await unlink(req.file.path).catch((error) => {
      if (error.code !== 'ENOENT') console.error('[disease] Could not clean up rejected upload', error.code);
    });
  }
});

router.get('/disease/history', requireAuth, async (req, res) => {
  const scans = await DiseaseScan.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ items: scans.map((s) => ({
    ...s.toObject(), name: TREATMENTS[s.label]?.name || null, weakMatch: Boolean(s.reviewReason) || !(s.confidence >= MIN_MODEL_SCORE),
  })) });
});

router.get('/disease/treatments', requireAuth, (_req, res) => res.json({ items: Object.values(TREATMENTS) }));

router.get('/price/options', requireAuth, (_req, res) => res.json({ variants: marketPrices.quoteOptions }));

router.post('/price/predict', requireAuth, async (req, res) => {
  const body = validate(
    z.object({
      crop: z.string().refine((c) => Object.hasOwn(cropById, c), 'Unknown crop'),
      grade: z.enum(GRADES).default('B'),
      quantity: z.union([
        z.number(),
        z.string().trim().regex(/^(?:\d+(?:\.\d*)?|\.\d+)$/).transform(Number),
      ]).pipe(z.number().positive().max(400_000_000)),
      quantityUnit: z.enum(['maund', 'kg']).default('maund'),
      district: z.string().refine((d) => Object.hasOwn(districtById, d), 'Unknown district'),
      market: z.string().refine((d) => Object.hasOwn(districtById, d), 'Unknown market').optional(),
      variant: z.string().regex(/^[a-z0-9_]+$/).max(30).optional(),
    }).refine((p) => p.quantityUnit === 'kg' || p.quantity <= 10_000_000, {
      message: 'Quantity exceeds the supported weight', path: ['quantity'],
    }),
    req.body
  );
  const quote = await marketPrices.getMarketQuote(body);
  res.json({
    ...quote,
    input: body,
    predicted: quote.pricePerMaund ?? null, // per-maund field for existing listing clients
    unit: 'PKR per maund (40 kg)',
    data_source: 'amis',
    ...marketPrices.quoteTotals(quote, body.quantity, body.quantityUnit),
    showPricePerKg: body.quantityUnit === 'kg',
  });
});

router.get('/weather', requireAuth, async (req, res) => {
  const q = validate(z.object({
    lat: z.coerce.number().optional(), lng: z.coerce.number().optional(), district: z.string().optional(),
    detail: z.literal('hourly').optional(),
  }), req.query);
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
  res.json(await getWeather(lat, lng, { includeHourly: q.detail === 'hourly' }));
});

module.exports = router;

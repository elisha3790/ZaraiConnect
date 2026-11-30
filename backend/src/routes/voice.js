/* KisaanAwaaz endpoints: send recorded Urdu audio (or typed text), get a spoken answer + app action. */
const router = require('express').Router();
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { audio } = require('../middleware/upload');
const { HttpError, validate } = require('../utils/http');
const { transcribe } = require('../services/voice/stt');
const { synthesize } = require('../services/voice/tts');
const { handleQuery } = require('../services/voice/assistant');
const { hasCredentials } = require('../services/voice/google');

router.get('/status', requireAuth, (_req, res) => {
  res.json({ speechToText: hasCredentials(), serverTts: hasCredentials() });
});

router.post('/query', requireAuth, audio.single('audio'), async (req, res) => {
  const body = validate(
    z.object({
      text: z.string().max(500).optional(),
      lat: z.coerce.number().optional(),
      lng: z.coerce.number().optional(),
      lang: z.enum(['ur', 'en']).optional(),
    }),
    req.body
  );
  let text = body.text?.trim();
  if (req.file) text = await transcribe(req.file.buffer);
  if (!text) throw new HttpError(422, 'I could not hear anything. Please speak again.');
  res.json(await handleQuery({ text, user: req.user, lat: body.lat, lng: body.lng, lang: body.lang }));
});

router.post('/tts', requireAuth, async (req, res) => {
  const { text, lang } = validate(z.object({ text: z.string().min(1).max(2000), lang: z.enum(['ur', 'en']).default('ur') }), req.body);
  res.json({ audio: await synthesize(text, lang) });
});

module.exports = router;

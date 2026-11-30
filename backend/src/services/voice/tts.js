/*
 * Urdu text-to-speech via Google Cloud TTS. Returns base64 MP3, or null when not configured —
 * the mobile app then speaks the text with the phone's own TTS engine (expo-speech).
 */
const { ttsClient } = require('./google');

const VOICES = {
  ur: { languageCode: 'ur-IN', name: 'ur-IN-Wavenet-A' },
  en: { languageCode: 'en-US', name: 'en-US-Standard-C' },
};

async function synthesize(text, lang = 'ur') {
  const client = ttsClient();
  if (!client || !text) return null;
  try {
    const [res] = await client.synthesizeSpeech({
      input: { text },
      voice: VOICES[lang] || VOICES.ur,
      audioConfig: { audioEncoding: 'MP3', speakingRate: 0.95 },
    });
    return Buffer.from(res.audioContent).toString('base64');
  } catch (err) {
    console.warn('[tts] synthesis failed, client will use on-device TTS:', err.message);
    return null;
  }
}

module.exports = { synthesize };

/* Normalize recorded audio for Gemini or Google Cloud Speech. */
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { gemini } = require('../../config');
const { hasCredentials, speechClient } = require('./google');
const { transcribeWithGemini } = require('./gemini');
const { HttpError } = require('../../utils/http');

const MAX_SECONDS = 60;
const hasSpeechProvider = () => Boolean(gemini.apiKey || hasCredentials());

function toLinear16(buffer) {
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-t', String(MAX_SECONDS + 1), '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1']);
    const chunks = [];
    let stderr = '';
    ff.stdout.on('data', (c) => chunks.push(c));
    ff.stderr.on('data', (c) => (stderr += c));
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`ffmpeg failed: ${stderr}`))));
    ff.stdin.on('error', () => {}); // ffmpeg may close stdin early on bad input; the close handler reports it
    ff.stdin.end(buffer);
  });
}

async function transcribe(buffer) {
  if (!hasSpeechProvider()) {
    throw new HttpError(503, 'Speech-to-text is not configured on the server. You can type your question instead.');
  }
  let pcm;
  try {
    pcm = await toLinear16(buffer);
  } catch {
    throw new HttpError(400, 'Could not read the audio recording');
  }
  if (pcm.length > MAX_SECONDS * 32000) throw new HttpError(413, 'Record up to 60 seconds at a time.');
  if (!pcm.length) return '';
  if (gemini.apiKey) {
    try {
      return await transcribeWithGemini(pcm);
    } catch (err) {
      if (!hasCredentials()) throw err;
    }
  }
  const client = speechClient();
  const [response] = await client.recognize({
    config: {
      encoding: 'LINEAR16',
      sampleRateHertz: 16000,
      languageCode: 'ur-PK',
      model: 'command_and_search',
    },
    audio: { content: pcm.toString('base64') },
  });
  return (response.results || []).map((r) => r.alternatives?.[0]?.transcript || '').join(' ').trim();
}

module.exports = { hasSpeechProvider, transcribe, toLinear16 };

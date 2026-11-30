/* Urdu speech-to-text via Google Cloud Speech. Any recorded format is converted to 16 kHz mono PCM first. */
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { speechClient } = require('./google');
const { HttpError } = require('../../utils/http');

function toLinear16(buffer) {
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1']);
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
  const client = speechClient();
  if (!client) {
    throw new HttpError(503, 'Speech-to-text is not configured on the server (set GOOGLE_APPLICATION_CREDENTIALS). You can type your question instead.');
  }
  let pcm;
  try {
    pcm = await toLinear16(buffer);
  } catch {
    throw new HttpError(400, 'Could not read the audio recording');
  }
  const [response] = await client.recognize({
    config: {
      encoding: 'LINEAR16',
      sampleRateHertz: 16000,
      languageCode: 'ur-PK',
      alternativeLanguageCodes: ['en-US'],
      enableAutomaticPunctuation: true,
    },
    audio: { content: pcm.toString('base64') },
  });
  return (response.results || []).map((r) => r.alternatives?.[0]?.transcript || '').join(' ').trim();
}

module.exports = { transcribe, toLinear16 };

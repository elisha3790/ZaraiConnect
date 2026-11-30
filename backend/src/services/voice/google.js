/* Lazily-created Google Cloud clients. All voice features degrade gracefully when credentials are missing. */
const fs = require('fs');
const config = require('../../config');

const hasCredentials = () => Boolean(config.google.credentials && fs.existsSync(config.google.credentials));

let speech, tts, dialogflow;

function speechClient() {
  if (!hasCredentials()) return null;
  if (!speech) {
    const { SpeechClient } = require('@google-cloud/speech');
    speech = new SpeechClient();
  }
  return speech;
}

function ttsClient() {
  if (!hasCredentials()) return null;
  if (!tts) {
    const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
    tts = new TextToSpeechClient();
  }
  return tts;
}

function dialogflowClient() {
  const { projectId, dialogflowAgentId, dialogflowLocation } = config.google;
  if (!hasCredentials() || !projectId || !dialogflowAgentId) return null;
  if (!dialogflow) {
    const { SessionsClient } = require('@google-cloud/dialogflow-cx');
    const apiEndpoint = dialogflowLocation === 'global' ? undefined : `${dialogflowLocation}-dialogflow.googleapis.com`;
    dialogflow = new SessionsClient(apiEndpoint ? { apiEndpoint } : {});
  }
  return dialogflow;
}

module.exports = { hasCredentials, speechClient, ttsClient, dialogflowClient };

/* Dialogflow and local matching handle known commands; Gemini interprets unfamiliar phrasing. */
const config = require('../../config');
const { dialogflowClient } = require('./google');
const { classifyWithGemini } = require('./gemini');
const nlu = require('./nlu');

function structValue(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('numberValue' in v) return v.numberValue;
  if ('boolValue' in v) return v.boolValue;
  if (v.listValue) return v.listValue.values.map(structValue);
  if (v.structValue) return Object.fromEntries(Object.entries(v.structValue.fields || {}).map(([k, x]) => [k, structValue(x)]));
  return null;
}

async function fromDialogflow(text, sessionId) {
  const client = dialogflowClient();
  if (!client) return null;
  const { projectId, dialogflowLocation, dialogflowAgentId } = config.google;
  try {
    const [res] = await client.detectIntent({
      session: client.projectLocationAgentSessionPath(projectId, dialogflowLocation, dialogflowAgentId, sessionId),
      queryInput: { text: { text }, languageCode: 'ur' },
    });
    const q = res.queryResult;
    const name = q?.match?.intent?.displayName;
    if (!name || q.match.matchType === 'NO_MATCH') return null;
    const p = Object.fromEntries(Object.entries(q.parameters?.fields || {}).map(([k, v]) => [k, structValue(v)]));
    // Dialogflow may return raw entity text; resolve it through our own extractor for canonical ids.
    const local = nlu.classify(text);
    return {
      intent: name,
      confidence: q.match.confidence ?? 1,
      params: {
        crop: local.params.crop || p.crop || null,
        district: local.params.district || p.district || null,
        quantity: p.quantity ?? local.params.quantity,
      },
      text,
      engine: 'dialogflow-cx',
    };
  } catch (err) {
    console.warn('[intent] Dialogflow failed, using built-in classifier:', err.message);
    return null;
  }
}

async function detectIntent(text, sessionId) {
  const df = await fromDialogflow(text, sessionId);
  if (df && Object.hasOwn(nlu.INTENTS, df.intent)) return df;
  const local = nlu.classify(text);
  if (local.intent === 'unknown' || local.confidence < 0.5) {
    const match = await classifyWithGemini(text);
    if (match) {
      return {
        ...local,
        intent: match.intent,
        params: { ...local.params, crop: match.crop || local.params.crop, district: match.district || local.params.district },
        engine: 'gemini',
      };
    }
  }
  return { ...local, engine: 'built-in' };
}

module.exports = { detectIntent };

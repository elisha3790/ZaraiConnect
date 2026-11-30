/*
 * Creates the KisaanAwaaz intents in an existing Dialogflow CX agent and routes them from the
 * Default Start Flow, using the training phrases in src/services/voice/nlu.js.
 *
 * Prerequisites (.env): GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_PROJECT_ID, DIALOGFLOW_AGENT_ID,
 * DIALOGFLOW_LOCATION. Create the agent in the console first with Urdu (ur) as a supported language.
 *
 *   npm run setup:dialogflow
 */
const config = require('../src/config');
const { INTENTS } = require('../src/services/voice/nlu');

const DEFAULT_FLOW = '00000000-0000-0000-0000-000000000000';

async function main() {
  const { projectId, dialogflowLocation: location, dialogflowAgentId: agentId } = config.google;
  if (!config.google.credentials || !projectId || !agentId) {
    throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS, GOOGLE_PROJECT_ID and DIALOGFLOW_AGENT_ID in .env');
  }
  const { IntentsClient, FlowsClient } = require('@google-cloud/dialogflow-cx');
  const opts = location === 'global' ? {} : { apiEndpoint: `${location}-dialogflow.googleapis.com` };
  const intents = new IntentsClient(opts);
  const flows = new FlowsClient(opts);
  const agent = intents.agentPath(projectId, location, agentId);

  const [existing] = await intents.listIntents({ parent: agent, languageCode: 'ur' });
  const byName = Object.fromEntries(existing.map((i) => [i.displayName, i]));

  const created = [];
  for (const [name, def] of Object.entries(INTENTS)) {
    const phrases = [...new Set([...def.phrases, ...def.keywords])];
    const trainingPhrases = phrases.map((text) => ({ parts: [{ text }], repeatCount: 1 }));
    if (byName[name]) {
      const intent = { ...byName[name], trainingPhrases };
      await intents.updateIntent({ intent, languageCode: 'ur', updateMask: { paths: ['training_phrases'] } });
      created.push(byName[name]);
      console.log(`updated  ${name} (${phrases.length} phrases)`);
    } else {
      const [intent] = await intents.createIntent({ parent: agent, intent: { displayName: name, trainingPhrases }, languageCode: 'ur' });
      created.push(intent);
      console.log(`created  ${name} (${phrases.length} phrases)`);
    }
  }

  // Intents only match when a route on the active flow references them.
  const flowName = flows.flowPath(projectId, location, agentId, DEFAULT_FLOW);
  const [flow] = await flows.getFlow({ name: flowName });
  const routed = new Set((flow.transitionRoutes || []).map((r) => r.intent));
  const newRoutes = created.filter((i) => !routed.has(i.name)).map((i) => ({ intent: i.name }));
  if (newRoutes.length) {
    flow.transitionRoutes = [...(flow.transitionRoutes || []), ...newRoutes];
    await flows.updateFlow({ flow, updateMask: { paths: ['transition_routes'] } });
  }
  console.log(`routed ${newRoutes.length} new intent(s) from the Default Start Flow. Done.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

require('dotenv').config({ quiet: true });

const env = process.env;

module.exports = {
  env: env.NODE_ENV || 'development',
  port: Number(env.PORT || 5000),
  mongoUri: env.MONGO_URI || '', // empty => in-memory MongoDB for local development
  jwtSecret: env.JWT_SECRET || 'dev-only-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '30d',
  mlServiceUrl: env.ML_SERVICE_URL || 'http://localhost:8000',
  publicUrl: env.PUBLIC_URL || `http://localhost:${env.PORT || 5000}`,
  // Comma-separated frontend origins. Empty allows any origin (local development).
  corsOrigins: (env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean),

  weather: {
    openWeatherKey: env.OPENWEATHER_API_KEY || '', // empty => Open-Meteo (free, no key)
    openWeatherOneCall: env.OPENWEATHER_ONE_CALL === 'true',
  },

  google: {
    // Path to a service-account JSON with Speech-to-Text, Text-to-Speech and Dialogflow CX enabled.
    credentials: env.GOOGLE_APPLICATION_CREDENTIALS || '',
    projectId: env.GOOGLE_PROJECT_ID || '',
    dialogflowLocation: env.DIALOGFLOW_LOCATION || 'global',
    dialogflowAgentId: env.DIALOGFLOW_AGENT_ID || '',
  },

  gemini: {
    apiKey: env.GEMINI_API_KEY || '',
    audioModel: env.GEMINI_AUDIO_MODEL || 'gemini-3.5-flash-lite',
  },

  escrow: {
    // Buyer inspection window after the farmer marks the order delivered.
    inspectionHours: Number(env.ESCROW_INSPECTION_HOURS || 24),
    // Farmer response window after a dispute is filed.
    disputeResponseHours: Number(env.ESCROW_DISPUTE_RESPONSE_HOURS || 24),
    platformFeePercent: Number(env.PLATFORM_FEE_PERCENT || 0),
    sweepIntervalMs: Number(env.ESCROW_SWEEP_MS || 60_000),
  },
};

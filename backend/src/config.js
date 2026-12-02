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
  corsOrigins: (env.CORS_ORIGIN || '').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean),
  // Number of reverse proxies in front of the API (Render, Vercel, Railway = 1). Needed for per-IP rate limits.
  trustProxy: env.TRUST_PROXY !== undefined ? Number(env.TRUST_PROXY) || 0 : env.NODE_ENV === 'production' ? 1 : 0,

  // Email delivery for sign-up and password-reset codes.
  // Provider is picked automatically: BREVO_API_KEY > RESEND_API_KEY > SMTP_USER/SMTP_PASS > console (dev only).
  email: {
    provider: (env.EMAIL_PROVIDER || '').trim().toLowerCase(),
    from: (env.EMAIL_FROM || '').trim(),
    smtp: {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT || 465),
      user: (env.SMTP_USER || '').trim(),
      // Gmail shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
      pass: (env.SMTP_PASS || '').replace(/\s+/g, ''),
    },
    brevoKey: (env.BREVO_API_KEY || '').trim(),
    resendKey: (env.RESEND_API_KEY || '').trim(),
  },

  // "Continue with Google" (OAuth web client from Google Cloud Console). Empty = button hidden.
  googleOAuth: {
    clientId: (env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: (env.GOOGLE_CLIENT_SECRET || '').trim(),
    // Expo Go returns to exp:// links. Allowed by default so phones can use Google sign-in during demos.
    allowExpoGo: env.GOOGLE_ALLOW_EXPO_GO !== 'false',
  },

  otp: {
    length: 6,
    ttlMinutes: Number(env.OTP_TTL_MINUTES || 10),
    resendSeconds: Number(env.OTP_RESEND_SECONDS || 60),
    maxAttempts: 5,
    maxSendsPerHour: 5,
    // Return the code in the API response so the app can show it. Never honoured in production.
    expose: env.OTP_EXPOSE === 'true' && env.NODE_ENV !== 'production',
  },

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

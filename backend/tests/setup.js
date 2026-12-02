// Isolated test environment: in-memory MongoDB, no ML service, no Google credentials.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = '';
process.env.ML_SERVICE_URL = 'http://127.0.0.1:9';
process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
process.env.GEMINI_API_KEY = '';
process.env.OPENWEATHER_API_KEY = '';
process.env.OPENWEATHER_ONE_CALL = 'false';
process.env.JWT_SECRET = 'test-secret';
// Never send real email from tests: force the console mail provider and keep codes out of responses.
process.env.EMAIL_PROVIDER = 'console';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
process.env.BREVO_API_KEY = '';
process.env.RESEND_API_KEY = '';
process.env.OTP_EXPOSE = 'false';
// Google sign-in starts switched off; the Google test turns it on with fake keys.
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
process.env.PUBLIC_URL = '';

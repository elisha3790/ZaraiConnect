// Isolated test environment: in-memory MongoDB, no ML service, no Google credentials.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = '';
process.env.ML_SERVICE_URL = 'http://127.0.0.1:9';
process.env.GOOGLE_APPLICATION_CREDENTIALS = '';
process.env.GEMINI_API_KEY = '';
process.env.OPENWEATHER_API_KEY = '';
process.env.OPENWEATHER_ONE_CALL = 'false';
process.env.JWT_SECRET = 'test-secret';

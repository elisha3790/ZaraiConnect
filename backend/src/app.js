const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const { UPLOAD_DIR, serveBackup } = require('./middleware/upload');
const { notFound, errorHandler } = require('./middleware/error');
const { CATEGORIES, CROPS, GRADES, DISTRICTS } = require('./data/crops');
const ml = require('./services/mlClient');
const mailer = require('./services/mailer');

function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors(config.corsOrigins.length ? { origin: config.corsOrigins } : {}));
  app.use(express.json({ limit: '1mb' }));
  if (config.env !== 'test') app.use(morgan('dev'));

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
  app.get('/uploads/:name', serveBackup);

  app.get('/api/health', async (_req, res) => res.json({ status: 'ok', ml: await ml.health(), email: mailer.status() }));
  app.get('/api/meta', (_req, res) => res.json({ categories: CATEGORIES, crops: CROPS, grades: GRADES, districts: DISTRICTS, unit: 'maund (40 kg)' }));

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/listings', require('./routes/listings').router);
  app.use('/api', require('./routes/bids'));
  app.use('/api/orders', require('./routes/orders').router);
  app.use('/api', require('./routes/ai'));
  app.use('/api/voice', require('./routes/voice'));
  app.use('/api/notifications', require('./routes/notifications'));
  app.use('/api/admin', require('./routes/admin'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

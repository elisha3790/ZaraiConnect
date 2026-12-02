const http = require('http');
const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const { initSocket } = require('./socket');
const escrow = require('./services/escrow');
const { seed } = require('./seed');

const mailer = require('./services/mailer');

async function main() {
  if (config.env === 'production' && (!config.jwtSecret || config.jwtSecret === 'dev-only-change-me')) {
    throw new Error('JWT_SECRET must be set to a long random string in production');
  }
  await db.connect();
  if (!config.mongoUri || process.env.SEED === 'true') await seed();

  const server = http.createServer(createApp());
  initSocket(server);
  escrow.startSweeper();

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] ZaraiConnect API listening on http://localhost:${config.port}`);
    console.log(`[api] ML service: ${config.mlServiceUrl}`);
    const googleProblem = require('./services/googleAuth').problem();
    if (googleProblem === null) console.log('[google] Continue with Google is enabled');
    else if (googleProblem !== 'not configured') console.error(`[google] Disabled: ${googleProblem}`);
    mailer.verifyConnection().then((r) => {
      if (r.provider === 'console') console.log('[mail] No email provider configured - verification codes are printed here (development only)');
      else if (r.ok) console.log(`[mail] Email provider: ${r.provider}`);
      else console.error(`[mail] ${r.provider} login failed: ${r.error}. Check SMTP_USER / SMTP_PASS (use a Gmail App Password).`);
    });
  });

  const shutdown = async () => {
    escrow.stopSweeper();
    server.close();
    await db.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

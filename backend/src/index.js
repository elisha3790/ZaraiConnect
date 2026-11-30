const http = require('http');
const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const { initSocket } = require('./socket');
const escrow = require('./services/escrow');
const { seed } = require('./seed');

async function main() {
  await db.connect();
  if (!config.mongoUri || process.env.SEED === 'true') await seed();

  const server = http.createServer(createApp());
  initSocket(server);
  escrow.startSweeper();

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] ZaraiConnect API listening on http://localhost:${config.port}`);
    console.log(`[api] ML service: ${config.mlServiceUrl}`);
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

const mongoose = require('mongoose');
const config = require('./config');

let memoryServer = null;

async function connect(uri = config.mongoUri) {
  let target = uri;
  if (!target) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    // First start on Windows can be slow (antivirus scans the mongod binary), hence the long timeout.
    memoryServer = await MongoMemoryServer.create({ instance: { launchTimeout: 120_000 } });
    target = memoryServer.getUri('zaraiconnect');
    console.log('[db] MONGO_URI not set - using in-memory MongoDB (data resets on restart)');
  }
  await mongoose.connect(target);
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return mongoose.connection;
}

async function disconnect() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connect, disconnect };

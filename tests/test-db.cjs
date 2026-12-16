const fs = require('node:fs');
const path = require('node:path');
const { MongoMemoryServer } = require('mongodb-memory-server');
module.exports = async function testDatabase() {
  const root = path.join(__dirname, '../.test-data');
  fs.mkdirSync(root, { recursive: true });
  const dbPath = fs.mkdtempSync(path.join(root, 'mongo-'));
  const mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' }, instance: { dbPath, args: [...(process.platform==='win32'?[]:['--nounixsocket']), '--wiredTigerCacheSizeGB', '0.25'] } });
  return { uri: mongo.getUri('ev_isolated_test'), pause: () => mongo.stop({ doCleanup: false }), resume: () => mongo.start(true), stop: async () => { await mongo.stop(); fs.rmSync(dbPath, { recursive: true, force: true }); } };
};

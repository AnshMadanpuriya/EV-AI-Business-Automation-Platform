const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createDatabaseConnection, databaseFailure } = require('../services/databaseConnection');
function fixture({ fail, init = async () => {} } = {}) {
  const connection = new EventEmitter(); connection.readyState = 0;
  const jobs = [], logs = [], readiness = [];
  const mongoose = { connection, calls: 0, async connect() { this.calls++; if (fail) throw fail; connection.readyState = 1; connection.emit('connected'); } };
  const manager = createDatabaseConnection({ mongoose, uri: 'not-logged', getModels: () => [{ init }], setReady: value => readiness.push(value), logger: { warn: value => logs.push(value), info: value => logs.push(value) }, schedule: (run, delay) => { const job = { run, delay }; jobs.push(job); return job; }, cancel: job => { job.cancelled = true; } });
  return { manager, mongoose, connection, jobs, logs, readiness };
}
test('startup failures retry with bounded backoff and no raw credentials in logs', async () => {
  const f = fixture({ fail: new Error('querySrv ECONNREFUSED mongodb://user:secret@private') });
  for (let i = 0; i < 8; i++) { await f.manager.connect(); assert.ok(f.jobs.at(-1).delay <= 30000); }
  assert.equal(f.jobs[0].delay, 1000); assert.equal(f.jobs.at(-1).delay, 30000);
  assert.equal(f.readiness.at(-1), false); assert.ok(!f.logs.join('').includes('secret')); assert.equal(f.logs.length, 1);
  f.manager.stop(); assert.equal(f.jobs.at(-1).cancelled, true); await f.manager.connect(); assert.equal(f.mongoose.calls, 8);
});
test('concurrent startup calls coalesce and readiness waits for indexes', async () => {
  let release; const indexed = new Promise(resolve => { release = resolve; });
  const f = fixture({ init: () => indexed });
  const a = f.manager.connect(), b = f.manager.connect(); assert.equal(a, b); assert.equal(f.mongoose.calls, 1);
  await Promise.resolve(); assert.equal(f.readiness.at(-1), false); release(); assert.equal(await a, true); assert.equal(f.readiness.at(-1), true); f.manager.stop();
});
test('established pool recovers without extra connects and clears readiness on loss', async () => {
  const f = fixture(); assert.equal(await f.manager.connect(), true);
  f.connection.readyState = 0; f.connection.emit('disconnected'); assert.equal(f.readiness.at(-1), false);
  assert.equal(await f.manager.connect(), false); assert.equal(f.mongoose.calls, 1); assert.equal(f.jobs.length, 0);
  f.connection.readyState = 1; f.connection.emit('connected'); await new Promise(setImmediate);
  assert.equal(f.readiness.at(-1), true); f.connection.emit('close'); assert.equal(f.manager.snapshot().state, 'stopped'); assert.equal(f.connection.listenerCount('connected'), 0);
});
test('late index completion cannot mark a disconnected or stopped connection ready', async () => {
  let release; const f = fixture({ init: () => new Promise(resolve => { release = resolve; }) });
  const result = f.manager.connect(); await Promise.resolve();
  f.connection.readyState = 0; f.connection.emit('disconnected'); release(); assert.equal(await result, false); assert.equal(f.readiness.at(-1), false); f.manager.stop();
});
test('index failure does not reconnect, drop indexes or report success', async () => {
  const f = fixture({ init: async () => { throw new Error('duplicate secret index'); } });
  assert.equal(await f.manager.connect(), false); assert.equal(f.manager.snapshot().failure, 'INDEX'); assert.equal(f.jobs.length, 0); assert.equal(await f.manager.connect(), false); assert.equal(f.mongoose.calls, 1); assert.ok(!f.logs.join('').includes('secret')); f.manager.stop();
});
for (const [code, error] of [['AUTH', Object.assign(new Error('bad auth secret'), { code: 18 })], ['CONFIG', Object.assign(new Error('secret'), { name: 'MongoParseError' })], ['TLS', new Error('certificate secret')]]) test(`${code} failure asks for attention rather than endlessly retrying`, async () => {
  const f = fixture({ fail: error }); assert.equal(await f.manager.connect(), false); assert.equal(f.manager.snapshot().failure, code); assert.equal(f.jobs.length, 0); assert.equal(f.readiness.at(-1), false); f.manager.stop();
});
test('known network categories are safe codes', () => { assert.equal(databaseFailure(new Error('querySrv ENOTFOUND')), 'DNS'); assert.equal(databaseFailure(new Error('timed out')), 'NETWORK'); });
test('scheduled startup retry becomes ready without another user command', async () => {
  const f = fixture({ fail: new Error('network timeout') });
  assert.equal(await f.manager.connect(), false);
  f.mongoose.connect = async function () { this.calls++; f.connection.readyState = 1; f.connection.emit('connected'); };
  f.jobs[0].run(); await new Promise(setImmediate);
  assert.equal(f.mongoose.calls, 2); assert.equal(f.manager.snapshot().state, 'ready'); assert.equal(f.readiness.at(-1), true); f.manager.stop();
});

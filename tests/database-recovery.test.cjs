const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('../backend/node_modules/mongoose');
const { setTimeout: delay } = require('node:timers/promises');
async function until(check, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await delay(200); }
  assert.fail('Connection readiness did not reach the expected state');
}
test('real database starts offline, retries, survives restart and preserves saved records', { timeout: 90000 }, async () => {
  process.env.NODE_ENV = 'test'; process.env.JWT_SECRET = 'isolated-recovery-test-secret-that-is-not-production';
  const database = await require('./test-db.cjs')();
  let server; const warnings = []; const warn = warning => warnings.push(warning.message);
  process.on('warning', warn);
  try {
    await database.pause(); process.env.MONGODB_URI = database.uri;
    const { app, connectDatabase } = require('../backend/server');
    server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    assert.equal(await connectDatabase(), false);
    let response = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 503); assert.equal(response.headers.get('retry-after'), '5');
    assert.equal((await response.json()).success, false);
    assert.equal((await fetch(`${base}/api/ready`)).status, 503);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    await database.resume(); await until(async () => (await fetch(`${base}/api/ready`)).status === 200);
    const { acquireOperationLock, releaseOperationLock } = require('../backend/services/operationLock');
    const Lease = require('../backend/models/OperationLock');
    // An upsert must return the new document without deprecated new:true options.
    const saved = await Lease.findOneAndUpdate({ key: 'recovery-record' }, { $set: { owner: 'before-outage', expiresAt: new Date(Date.now() + 60000) } }, { upsert: true, returnDocument: 'after' });
    assert.equal(saved.owner, 'before-outage');
    const lock = await acquireOperationLock('recovery-lock'); assert.ok(lock); await releaseOperationLock(lock);
    await database.pause(); await until(async () => (await fetch(`${base}/api/ready`)).status === 503);
    response = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 503);
    await database.resume(); await until(async () => (await fetch(`${base}/api/ready`)).status === 200);
    assert.equal((await Lease.findOne({ key: 'recovery-record' })).owner, 'before-outage');
    assert.equal(warnings.filter(text => /the `new` option/.test(text)).length, 0);
  } finally {
    process.off('warning', warn);
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect(); await database.stop();
  }
});

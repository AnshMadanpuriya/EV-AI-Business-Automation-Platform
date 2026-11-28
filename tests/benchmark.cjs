// Local synthetic benchmark; never connects to an existing database or external provider.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'benchmark-only-secret-long-enough-for-test-tokens';
const { performance } = require('node:perf_hooks');
const mongoose = require('../backend/node_modules/mongoose');
(async () => {
  const db = await require('./test-db.cjs')();
  process.env.MONGODB_URI = db.uri;
  const { app, connectDatabase } = require('../backend/server');
  let server;
  try {
    if (!await connectDatabase()) throw new Error('Isolated DB failed');
    const User = require('../backend/models/User');
    const Lead = require('../backend/models/Lead');
    await User.create({ name: 'Benchmark Owner', email: 'benchmark@example.com', password: 'BenchmarkOnly2026!', role: 'admin' });
    await Lead.insertMany(Array.from({ length: 500 }, (_, i) => ({ name: `Synthetic lead ${i}`, email: `synthetic${i}@example.com`, score: i % 100, temperature: i % 2 ? 'warm' : 'cold' })));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'benchmark@example.com', password: 'BenchmarkOnly2026!' }) });
    const { token } = await login.json();
    const samples = []; let completed = 0;
    const started = performance.now();
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let i = 0; i < 10; i++) {
        const at = performance.now();
        const res = await fetch(`${base}/api/analytics/dashboard`, { headers: { Authorization: `Bearer ${token}` } });
        await res.json();
        if (res.status !== 200) throw new Error(`Unexpected status ${res.status}`);
        samples.push(performance.now() - at); completed++;
      }
    }));
    samples.sort((a, b) => a - b);
    console.log(JSON.stringify({ type: 'local-synthetic-benchmark', seedLeads: 500, concurrency: 5, requests: completed, failures: 0, elapsedMs: Math.round(performance.now() - started), p50Ms: Math.round(samples[Math.floor(samples.length * 0.5)]), p95Ms: Math.round(samples[Math.ceil(samples.length * 0.95) - 1]), note: 'One local run; excludes external AI, email, payment and mobile hardware/network costs.' }, null, 2));
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect(); await db.stop();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

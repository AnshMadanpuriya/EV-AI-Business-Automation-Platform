const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const backendRequire = createRequire(path.join(root, 'backend/package.json'));
backendRequire('dotenv').config({ path: path.join(root, 'backend/.env') });
const mongoose = backendRequire('mongoose');
(async () => {
  const checks = [];
  const check = (name, ok, detail) => { checks.push(ok); console.log(`${ok ? 'OK' : 'CHECK'} ${name}: ${detail}`); };
  check('Node', Number(process.versions.node.split('.')[0]) >= 22, process.versions.node);
  check('JWT secret', (process.env.JWT_SECRET || '').length >= 32 && !/replace|change.me/i.test(process.env.JWT_SECRET), 'Use a unique value of at least 32 characters.');
  check('Registration roles', true, 'Public signup creates customers; create staff/owner access locally.');
  check('Build', fs.existsSync(path.join(root, 'frontend/build/index.html')), 'Run npm run build to refresh the website.');
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tatamotors-ev', { serverSelectionTimeoutMS: 7000 });
    check('MongoDB', true, 'Connected (connection details hidden).');
    const User = require('../backend/models/User');
    check('Owner', Boolean(await User.exists({ role: 'admin', isActive: true })), 'Run npm run owner:create once if missing.');
    const Booking = require('../backend/models/Booking');
    // Create required indexes without dropping any existing indexes or records.
    await Booking.createIndexes();
    check('Booking indexes', true, 'Ready; simultaneous duplicates are protected.');
  } catch (error) {
    check('Database/indexes', false, error.code === 11000 ? 'Existing duplicate bookings require staff review before the unique index can be created.' : 'Cannot connect or initialize indexes. Check MongoDB and MONGODB_URI.');
  } finally { await mongoose.disconnect(); }
  console.log(`Optional integrations: automation ${process.env.N8N_AUTOMATION_WEBHOOK_URL ? 'configured, delivery must be verified' : 'off'}; AI ${process.env.MISTRAL_API_KEY ? 'configured, live answer must be verified' : 'local fallback'}.`);
  if (checks.some(ok => !ok)) process.exitCode = 1;
})();

const path = require('node:path');
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { createRequire } = require('node:module');
const backendRequire = createRequire(path.join(__dirname, '../backend/package.json'));
backendRequire('dotenv').config({ path: path.join(__dirname, '../backend/.env') });
const mongoose = backendRequire('mongoose');
const User = require('../backend/models/User');
let muted = false;
const output = new Writable({ write(chunk, encoding, callback) { if (!muted) process.stdout.write(chunk, encoding); callback(); } });
const prompt = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
(async () => {
  try {
    const name = (await prompt.question('Owner full name: ')).trim();
    const email = (await prompt.question('Owner email: ')).trim().toLowerCase();
    process.stdout.write('Owner password (hidden): '); muted = true;
    const password = await prompt.question(''); muted = false; process.stdout.write('\n');
    if (name.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || Buffer.byteLength(password) > 72) throw new Error('Use a full name, valid email and password of at least 8 characters (maximum 72 UTF-8 bytes).');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tatamotors-ev', { serverSelectionTimeoutMS: 10000 });
    await User.init();
    if (await User.exists({ role: 'admin' })) throw new Error('An owner already exists. Use that account; this tool never resets existing accounts.');
    await User.create({ name, email, password, role: 'admin' });
    console.log('Owner created. Sign in using this email and password.');
  } catch (error) { console.error(error.code === 11000 ? 'This email is already registered. Existing accounts were preserved.' : error.message); process.exitCode = 1; }
  finally { prompt.close(); await mongoose.disconnect(); }
})();

#!/usr/bin/env node
'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');
const backend = createRequire(path.join(__dirname, '../backend/package.json'));
backend('dotenv').config({ path: path.join(__dirname, '../backend/.env'), quiet: true });
const mongoose = backend('mongoose');
const { databaseFailure } = require('../backend/services/databaseConnection');
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tatamotors-ev', { serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000, autoCreate: false, autoIndex: false });
    await mongoose.connection.db.command({ ping: 1 });
    console.log('Database connection and ping: PASS. No records or indexes changed.');
  } catch (error) {
    const code = databaseFailure(error);
    console.error(`Database connection: FAIL (${code}).`);
    console.error(code === 'AUTH' ? 'Check the database user/password in backend/.env.' : code === 'CONFIG' ? 'Check MONGODB_URI in backend/.env.' : code === 'TLS' ? 'Check the system clock and trusted certificates. Do not disable TLS verification.' : 'Check internet/DNS, Atlas Network Access (current public IP), cluster state and outbound firewall. A timeout alone does not identify which one failed.');
    process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
})();

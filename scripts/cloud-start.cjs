'use strict';
// Production entry point. Both servers share one container; Python is private.
// Do not use this to replace the local Windows development entry point.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');

function prepareEnvironment(values) {
  const env = { ...values, NODE_ENV: 'production' };
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 8000) throw new Error('PORT must be a valid web port other than the private RAG port 8000.');
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI must be configured in hosting variables.');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || /replace|change.me/i.test(env.JWT_SECRET)) throw new Error('A strong JWT_SECRET is required.');
  env.PORT = String(port);
  env.PYTHONUTF8 = '1';
  env.RAG_SERVICE_URL = 'http://127.0.0.1:8000';
  env.EV_KNOWLEDGE_API_URL = `http://127.0.0.1:${port}/api/ev/context`;
  if (env.RAILWAY_PUBLIC_DOMAIN) {
    const url = new URL(`https://${env.RAILWAY_PUBLIC_DOMAIN}`);
    const origins = (env.FRONTEND_URLS || '').split(',').map(v => v.trim()).filter(Boolean);
    env.FRONTEND_URLS = [...new Set([...origins, url.origin])].join(',');
  }
  return env;
}

async function ensureOwner(env, { mongoose, User, sleep = delay, log = console } = {}) {
  if (!env.EV_OWNER_EMAIL || !env.EV_OWNER_PASSWORD) { log.info('Owner bootstrap not configured; existing accounts are not changed.'); return; }
  const email = env.EV_OWNER_EMAIL.trim().toLowerCase();
  const password = env.EV_OWNER_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || Buffer.byteLength(password) > 72 || /replace|change.me|password123/i.test(password)) {
    log.warn('Owner bootstrap skipped: configure a valid email and a strong 12+ character password. No account was changed.'); return;
  }
  mongoose ||= require('../backend/node_modules/mongoose');
  User ||= require('../backend/models/User');
  for (let i = 0; i < 6; i++) {
    try {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 2 });
      await User.init();
      if (await User.exists({ role: 'admin' })) { log.info('Owner account already exists; preserved.'); return; }
      if (await User.exists({ email })) { log.warn('Owner email is already registered; no account was promoted.'); return; }
      await User.create({ name: env.EV_OWNER_NAME || 'Showroom owner', email, password, role: 'admin' });
      log.info('Owner account initialized.'); return;
    } catch {
      if (i === 5) { log.warn('Owner bootstrap unavailable. Database startup and public service will retry normally.'); return; }
      await sleep(Math.min(2 ** i * 1000, 10000));
    } finally { await mongoose.disconnect().catch(() => {}); }
  }
}

function sheetFile(env) {
  // Cloud variables can hold the JSON instead of a machine-specific Windows path.
  // Never log its contents. It is deliberately excluded from the image.
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON) return () => {};
  let value;
  try { value = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON); }
  catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON must be valid service-account JSON.'); }
  if (value.type !== 'service_account' || !value.client_email || !value.private_key) throw new Error('Invalid Google service-account configuration.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-sheets-'));
  const target = path.join(dir, 'credentials.json');
  fs.writeFileSync(target, JSON.stringify(value), { mode: 0o600 });
  env.GOOGLE_SERVICE_ACCOUNT_FILE = target;
  delete env.GOOGLE_SERVICE_ACCOUNT_JSON;
  return () => fs.rmSync(dir, { recursive: true, force: true });
}

async function main() {
  const env = prepareEnvironment(process.env);
  const children = new Set();
  let stopping = false;
  let cleanup = () => {};
  function stop(code) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const child of children) child.kill('SIGTERM');
    if (!children.size) { cleanup(); process.exit(code); }
    setTimeout(() => { for (const child of children) child.kill('SIGKILL'); cleanup(); process.exit(code); }, 12000).unref();
  }
  process.on('SIGTERM', () => stop(0));
  process.on('SIGINT', () => stop(0));
  try {
    cleanup = sheetFile(env);
    await ensureOwner(env);
    if (stopping) return;
    function launch(name, command, args) {
      const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
      children.add(child);
      child.once('error', () => { console.error(`${name} failed to launch.`); stop(1); });
      child.once('exit', () => {
        children.delete(child);
        if (!stopping) { console.error(`${name} stopped unexpectedly; restarting the cloud container.`); stop(1); }
        else if (!children.size) { cleanup(); process.exit(process.exitCode || 0); }
      });
    }
    launch('Python RAG', 'python', ['-X', 'utf8', '-m', 'uvicorn', 'app:app', '--app-dir', path.join(root, 'rag-service'), '--host', '127.0.0.1', '--port', '8000']);
    launch('Website', process.execPath, [path.join(root, 'backend/server.js')]);
  } catch (err) { cleanup(); throw err; }
}
if (require.main === module) main().catch(() => { console.error('Cloud startup failed. Review required hosting variables and server dependencies.'); process.exitCode = 1; });
module.exports = { prepareEnvironment, ensureOwner, sheetFile };

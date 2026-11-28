const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const envPath = path.join(root, 'backend/.env');
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) { console.error('Install Node.js 22.12 or newer, then run this command again.'); process.exit(1); }
if (!fs.existsSync(envPath)) {
  fs.writeFileSync(envPath, [
    'PORT=5000', 'NODE_ENV=development',
    'MONGODB_URI=mongodb://127.0.0.1:27017/tatamotors-ev',
    `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`, 'JWT_EXPIRES_IN=8h',
    'ALLOW_PUBLIC_REGISTRATION=true', 'FRONTEND_URLS=http://localhost:3000',
    'N8N_AUTOMATION_WEBHOOK_URL=', 'N8N_WEBHOOK_SECRET=',
  ].join('\n') + '\n', { mode: 0o600 });
  console.log('Created backend/.env with a unique secret. Set MONGODB_URI if using Atlas.');
} else console.log('Existing backend/.env preserved.');
console.log('Create the owner once with: npm run owner:create');
console.log('Website: http://localhost:5000 after npm start; MongoDB is required for saved data.');

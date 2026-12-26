process.env.CHARGING_INDIA_DIRECTORY_ENABLED = "false"; // Deterministic browser server: provider calls use intercepted fixtures.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'browser-test-secret-that-is-only-used-for-local-tests';
process.env.ALLOW_PUBLIC_REGISTRATION = 'false';
for (const key of ['OPENCHARGEMAP_API_KEY','MISTRAL_API_KEY','EV_API_KEY','N8N_AUTOMATION_WEBHOOK_URL','N8N_BOOKING_WEBHOOK_URL','N8N_LEAD_WEBHOOK_URL','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET']) process.env[key] = '';
const mongoose = require('../backend/node_modules/mongoose');
(async () => {
  const db = await require('./test-db.cjs')();
  process.env.MONGODB_URI = db.uri;
  const { app, connectDatabase } = require('../backend/server');
  if (!await connectDatabase()) throw new Error('Isolated test database failed');
  const User = require('../backend/models/User');
  await User.create({ name: 'Browser Owner', email: 'browser@example.com', password: 'BrowserTest2026!', role: 'admin' });
  await User.create({ name: 'Browser Viewer', email: 'browser-viewer@example.com', password: 'ViewerTest2026!', role: 'viewer' });
  await User.create({name:'Browser Manager',email:'browser-manager@example.com',password:'ManagerTest2026!',role:'manager'});
  await User.create({name:'Browser Client',email:'browser-client@example.com',password:'ClientTest2026!',role:'user'});
  const previewApp = require('../backend/node_modules/express')();
  previewApp.get('/mobile-qa.html', (req, res) => res.sendFile(require('node:path').join(__dirname, 'mobile-qa.html')));
  // Browser-only fixture: the database and account are disposable synthetic data.
  previewApp.get('/qa-owner', async (req, res) => {
    const user = await User.findOne({ email: 'browser@example.com' });
    const token = require('../backend/node_modules/jsonwebtoken').sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '10m' });
    res.type('html').send(`<script>localStorage.setItem('ev_token',${JSON.stringify(token)});location.replace('/dashboard')</script>`);
  });
  previewApp.get('/qa-session/:role',async(req,res)=>{const emails={admin:'browser@example.com',manager:'browser-manager@example.com',user:'browser-client@example.com'};const email=emails[req.params.role];if(!email)return res.sendStatus(404);const user=await User.findOne({email});const token=require('../backend/node_modules/jsonwebtoken').sign({userId:user._id},process.env.JWT_SECRET,{expiresIn:'10m'});res.type('html').send(`<script>localStorage.setItem('ev_token',${JSON.stringify(token)});location.replace('/dashboard')</script>`);});
  previewApp.use(app);
  const server = previewApp.listen(Number(process.env.PORT || process.argv[process.argv.indexOf('--port') + 1]) || 5099, '0.0.0.0');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const tunnel = await require('./browser-tls-proxy.cjs')(server.address().port, 5100);
  console.log('Browser test server ready at http://127.0.0.1:5099; disposable HTTPS tunnel at https://127.0.0.1:5100');
  const stop = async () => { await tunnel.close(); server.close(async () => { await mongoose.disconnect(); await db.stop(); process.exit(0); }); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
})().catch(error => { console.error(error); process.exit(1); });

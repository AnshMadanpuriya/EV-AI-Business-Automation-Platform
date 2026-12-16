const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(40).toString('hex');
process.env.ALLOW_PUBLIC_REGISTRATION = 'false';
process.env.MISTRAL_API_KEY = '';
process.env.EV_API_KEY = '';
process.env.EV_LIVE_WEB_ENABLED = 'false';
process.env.N8N_AUTOMATION_WEBHOOK_URL = '';
process.env.N8N_BOOKING_WEBHOOK_URL = '';
process.env.N8N_LEAD_WEBHOOK_URL = '';
process.env.RAZORPAY_WEBHOOK_SECRET = 'isolated-test-webhook-secret';
const { createRequire } = require('node:module');
const backendRequire = createRequire(require('node:path').join(__dirname, '../backend/package.json'));
const mongoose = backendRequire('mongoose');
let server, database, base, ownerToken, viewerToken, bookingId;
const request = async (route, { method = 'GET', data, token, headers = {} } = {}) => {
  const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
  return { status: response.status, body: await response.json() };
};
const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const booking = { name: 'Test Customer', email: 'customer@example.com', phone: '9876543210', vehicle: 'Nexon EV', date: futureDate, timeSlot: '11:00 AM', city: 'Indore', pincode: '452001', consent: { privacyAccepted: true } };

before(async () => {
  database = await require('./test-db.cjs')();
  process.env.MONGODB_URI = database.uri;
  const { app, connectDatabase } = require('../backend/server');
  assert.equal(await connectDatabase(), true);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  const User = require('../backend/models/User');
  await User.create({ name: 'Test Owner', email: 'owner@example.com', password: 'OwnerTest2026!', role: 'admin' });
  await User.create({ name: 'Test Viewer', email: 'customer-role@example.com', password: 'ViewerTest2026!', role: 'user' });
  await User.create({ name: 'Inactive Owner', email: 'inactive@example.com', password: 'Inactive2026!', role: 'admin', isActive: false });
  ownerToken = (await request('/api/auth/login', { method: 'POST', data: { email: 'owner@example.com', password: 'OwnerTest2026!' } })).body.token;
  viewerToken = (await request('/api/auth/login', { method: 'POST', data: { email: 'customer-role@example.com', password: 'ViewerTest2026!' } })).body.token;
});
after(async () => { if (server) await new Promise(resolve => server.close(resolve)); await mongoose.disconnect(); if (database) await database.stop(); });

test('closed registration cannot claim ownership and inactive accounts cannot log in', async () => {
  const blocked = await request('/api/auth/register', { method: 'POST', data: { name: 'Attacker', email: 'x@example.com', password: 'Password123' } });
  assert.equal(blocked.status, 403);
  const inactive = await request('/api/auth/login', { method: 'POST', data: { email: 'inactive@example.com', password: 'Inactive2026!' } });
  assert.equal(inactive.status, 401);
  const me = await request('/api/auth/me', { token: ownerToken });
  assert.equal(me.status, 200); assert.equal(me.body.user.password, undefined);
});
test('public signup, when enabled, always creates a customer', async () => {
  process.env.ALLOW_PUBLIC_REGISTRATION = 'true';
  const result = await request('/api/auth/register', { method: 'POST', data: { name: 'Public User', email: 'public@example.com', password: 'Password123', role: 'admin' } });
  process.env.ALLOW_PUBLIC_REGISTRATION = 'false';
  assert.equal(result.status, 201); assert.equal(result.body.user.role, 'user');
});
test('viewers and anonymous visitors cannot read dealership customer data', async () => {
  for (const route of ['/api/leads', '/api/bookings', '/api/enquiry', '/api/chat/sessions', '/api/analytics/owner']) {
    assert.equal((await request(route)).status, 401, route);
    assert.equal((await request(route, { token: viewerToken })).status, 403, route);
  }
});
test('booking saves one receipt, supports retries, and refuses a changed payload', async () => {
  const headers = { 'Idempotency-Key': 'test-request-1' };
  const first = await request('/api/bookings', { method: 'POST', data: booking, headers });
  assert.equal(first.status, 201); assert.ok(first.body.booking.bookingCode);
  assert.equal(first.body.booking.email, undefined); assert.equal(first.body.booking.phone, undefined); assert.equal(first.body.booking.leadId, undefined);
  const retry = await request('/api/bookings', { method: 'POST', data: booking, headers });
  assert.equal(retry.status, 200); assert.equal(retry.body.duplicate, true);
  assert.deepEqual(retry.body.booking, first.body.booking);
  const changed = await request('/api/bookings', { method: 'POST', data: { ...booking, name: 'Another Person' }, headers });
  assert.equal(changed.status, 409);
  const list = await request('/api/bookings', { token: ownerToken });
  assert.equal(list.body.total, 1); bookingId = list.body.bookings[0]._id;
});
test('simultaneous duplicate submissions create only one booking', async () => {
  const payload = { ...booking, phone: '9876543211', email: 'parallel@example.com' };
  const results = await Promise.all([1, 2, 3].map(i => request('/api/bookings', { method: 'POST', data: payload, headers: { 'Idempotency-Key': `parallel-${i}` } })));
  assert.equal(results.filter(result => result.status === 201).length, 1);
  assert.equal(results.filter(result => result.status === 409).length, 2);
  assert.equal(await mongoose.model('Lead').countDocuments({email:'parallel@example.com'}),1,'failed booking races must not leave extra intake records');
});
test('booking lifecycle rejects invalid moves and empty reschedules', async () => {
  assert.equal((await request(`/api/bookings/${bookingId}`, { method: 'PUT', token: ownerToken, data: { status: 'completed' } })).status, 400);
  assert.equal((await request(`/api/bookings/${bookingId}/reschedule`, { method: 'POST', token: ownerToken, data: {} })).status, 400);
  assert.equal((await request(`/api/bookings/${bookingId}`, { method: 'PUT', token: ownerToken, data: { status: 'confirmed' } })).status, 200);
  assert.equal((await request(`/api/bookings/${bookingId}/reschedule`, { method: 'POST', token: ownerToken, data: { date: futureDate, timeSlot: '3:00 PM' } })).body.booking.status, 'pending');
  assert.equal((await request(`/api/bookings/${bookingId}/cancel`, { method: 'POST', token: ownerToken, data: { reason: 'Customer requested' } })).body.booking.status, 'cancelled');
  assert.equal((await request(`/api/bookings/${bookingId}/cancel`, { method: 'POST', token: ownerToken, data: {} })).body.duplicate, true);
});
test('contact enquiries and leads persist without leaking internal records', async () => {
  const enquiry = await request('/api/enquiry', { method: 'POST', data: { name: 'Contact Customer', email: 'contact@example.com', message: 'Please arrange an EV demo' } });
  assert.equal(enquiry.status, 201); assert.equal(enquiry.body.enquiry, undefined);
  const lead = await request('/api/leads/qualify', { method: 'POST', data: { name: 'Public Lead', email: 'lead@example.com' } });
  assert.equal(lead.status, 201); assert.equal(lead.body.lead, undefined);
  const list = await request('/api/enquiry', { token: ownerToken });
  const id = list.body.enquiries[0]._id;
  await request(`/api/enquiry/${id}`, { method: 'PUT', token: ownerToken, data: { status: 'read', email: 'tampered@example.com', name: 'tampered' } });
  const saved = await mongoose.model('Enquiry').findById(id);
  assert.equal(saved.email, 'contact@example.com'); assert.equal(saved.status, 'read');
  const manual = await request('/api/leads/manual', { method: 'POST', token: ownerToken, data: { name: 'Staff Lead', phone: '9876543222', consent: { whatsapp: false } } });
  assert.equal(manual.status, 201);
  const id2 = manual.body.lead._id;
  assert.equal((await request(`/api/leads/${id2}/follow-up`, { method: 'POST', token: ownerToken, data: { channel: 'whatsapp' } })).status, 400);
  assert.equal((await request(`/api/leads/${id2}/handoff`, { method: 'POST', token: ownerToken, data: { reason: 'Human review' } })).status, 200);
});
test('chat fallback persists a continuous session and analytics report actual records', async () => {
  const one = await request('/api/chat', { method: 'POST', data: { message: 'How do I charge my EV?' } });
  assert.equal(one.status, 200); assert.equal(one.body.mode, 'catalog');
  await request('/api/chat', { method: 'POST', data: { message: 'Tell me about battery care', sessionId: one.body.sessionId } });
  const sessions = await request('/api/chat/sessions', { token: ownerToken });
  assert.equal(sessions.body.total, 1); assert.equal(sessions.body.sessions[0].messages.length, 4);
  assert.equal((await request('/api/analytics/dashboard', { token: ownerToken })).status, 200);
  assert.equal((await request('/api/ready')).status, 200);
});
test('payment webhook rejects invalid signatures and accepts signed unknown events', async () => {
  assert.equal((await request('/api/payments/webhook', { method: 'POST', data: { event: 'unknown' } })).status, 401);
  const payload = { event: 'unknown', created_at: Math.floor(Date.now() / 1000) };
  const signature = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(JSON.stringify(payload)).digest('hex');
  const accepted = await request('/api/payments/webhook', { method: 'POST', data: payload, headers: { 'x-razorpay-signature': signature, 'x-razorpay-event-id': 'test-event-1' } });
  assert.equal(accepted.status, 200); assert.equal(accepted.body.ignored, true);
  const duplicate = await request('/api/payments/webhook', { method: 'POST', data: payload, headers: { 'x-razorpay-signature': signature, 'x-razorpay-event-id': 'test-event-1' } });
  assert.equal(duplicate.body.duplicate, true);
});

test('subscription creation lock serializes concurrent operations and can be released safely', async () => {
  const { acquireOperationLock, releaseOperationLock } = require('../backend/services/operationLock');
  const leases = await Promise.all([1, 2, 3, 4].map(() => acquireOperationLock('test-subscription-lock')));
  assert.equal(leases.filter(Boolean).length, 1);
  await releaseOperationLock(leases.find(Boolean));
  const retry = await acquireOperationLock('test-subscription-lock');
  assert.ok(retry); await releaseOperationLock(retry);
});

test('admin, manager and client accounts receive different access and repeated provisioning preserves passwords', async()=>{
 const {provisionAccounts}=require('../backend/services/provisionAccounts');
 const accounts=await provisionAccounts();
 const tokens={};
 for(const account of accounts){assert.ok(account.password?.length>=20);const login=await request('/api/auth/login',{method:'POST',data:{email:account.email,password:account.password}});assert.equal(login.status,200);assert.equal(login.body.user.role,account.role);tokens[account.role]=login.body.token;}
 const again=await provisionAccounts();assert.equal(again.some(account=>account.password!==null),false);
 assert.equal((await request('/api/auth/users',{token:tokens.admin})).status,200);
 assert.equal((await request('/api/auth/users',{token:tokens.manager})).status,403);
 assert.equal((await request('/api/integrations/status',{token:tokens.manager})).status,200);
 assert.equal((await request('/api/integrations/status',{token:tokens.user})).status,403);
 assert.equal((await request('/api/chat/sessions',{token:tokens.user})).status,403);
 const lead=await request('/api/leads/manual',{method:'POST',token:tokens.manager,data:{name:'Manager Test Lead',phone:'9876543266'}});
 assert.equal(lead.status,201);
 assert.equal((await request(`/api/leads/${lead.body.lead._id}`,{method:'DELETE',token:tokens.manager})).status,403);
 assert.equal((await request('/api/integrations/messages/retry',{method:'POST',token:tokens.manager})).status,200);
});
test('chat turn retries are idempotent and the sheet worker keeps failed turns retryable',async()=>{
 const Event=require('../backend/models/ChatSheetEvent');
 const body={message:'How do I charge an EV?',sessionId:'integration-sheet-session',messageId:'integration-sheet-turn'};
 const first=await request('/api/chat',{method:'POST',data:body});assert.equal(first.status,200);assert.equal(first.body.messageSync,'not-configured');
 const second=await request('/api/chat',{method:'POST',data:body});assert.equal(second.body.duplicate,true);assert.equal(await Event.countDocuments({sessionId:body.sessionId}),1);
 assert.equal((await request('/api/chat',{method:'POST',data:{...body,message:'A different question'}})).status,409);
 process.env.BOOKING_SHEET_ID='synthetic-sheet';process.env.GOOGLE_SERVICE_ACCOUNT_FILE='/never-read/injected-test.json';
 const {tick}=require('../backend/services/chatSheetWorker');
 try {
   await tick({write:async()=>{throw Object.assign(new Error('secret must not persist'),{response:{status:403}});}});
   const failed=await Event.findOne({sessionId:body.sessionId});assert.equal(failed.status,'failed');assert.equal(failed.error,'Google HTTP 403');assert.ok(failed.nextAttemptAt>new Date());
   await Event.updateMany({status:'failed'},{$unset:{nextAttemptAt:''}});
   await tick({write:async events=>{assert.ok(events.length>0);}});
   assert.equal((await Event.findOne({sessionId:body.sessionId})).status,'synced');
 } finally {delete process.env.BOOKING_SHEET_ID;delete process.env.GOOGLE_SERVICE_ACCOUNT_FILE;}
});
test('server RAG answer is recorded for the same dashboard and Sheets pipeline',async()=>{
 const http=require('node:http');const rag=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({answer:'Synthetic grounded answer',mode:'rag',sources:['fixture.txt']}));});
 await new Promise(resolve=>rag.listen(0,'127.0.0.1',resolve));process.env.RAG_SERVICE_URL=`http://127.0.0.1:${rag.address().port}`;
 try {
   const result=await request('/api/chat',{method:'POST',data:{message:'Explain an unfamiliar electrochemical research question zyx',sessionId:'rag-sheet-integration'}});
   assert.equal(result.status,200);assert.equal(result.body.response,'Synthetic grounded answer');assert.equal(result.body.mode,'rag');
   const event=await require('../backend/models/ChatSheetEvent').findOne({sessionId:'rag-sheet-integration'});assert.equal(event.answer,result.body.response);assert.equal(event.status,'queued');
 } finally {delete process.env.RAG_SERVICE_URL;await new Promise(resolve=>rag.close(resolve));}
});

test('configured Python assistant receives charging and model-list questions before the Node fast fallback',async()=>{
 const http=require('node:http');let requests=0;const rag=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/health'){res.end(JSON.stringify({ready:true,mode:'rag'}));return;}requests++;res.end(JSON.stringify({answer:'Previously configured Python RAG answer',mode:'rag',sources:['fixture.txt']}));});
 await new Promise(resolve=>rag.listen(0,'127.0.0.1',resolve));process.env.RAG_SERVICE_URL=`http://127.0.0.1:${rag.address().port}`;
 try {
  const health=await request('/api/assistant/status');assert.equal(health.body.rag.ready,true);assert.equal(health.body.rag.mode,'rag');
  for(const message of ['How do I charge an EV?','list Tata EV models']){const result=await request('/api/chat',{method:'POST',data:{message}});assert.equal(result.status,200);assert.equal(result.body.response,'Previously configured Python RAG answer');}
  assert.equal(requests,2);
  const catalog=await request('/api/chat',{method:'POST',data:{message:'How do I charge an EV?',catalogOnly:true}});assert.equal(catalog.status,200);assert.equal(requests,2);
 } finally {delete process.env.RAG_SERVICE_URL;await new Promise(resolve=>rag.close(resolve));}
});

test('unverified public contact details cannot overwrite an existing staff-managed CRM record',async()=>{
 const Lead=require('../backend/models/Lead');
 const existing=await Lead.create({name:'Protected customer',email:'protected@example.com',phone:'9876543277',source:'manual',status:'converted',notes:'Keep staff notes',consent:{whatsapp:false,marketing:false},automationPaused:true});
 for(const [route,data] of [
  ['/api/leads/qualify',{name:'Unverified visitor',email:existing.email,phone:existing.phone,notes:'Replace the staff notes',consent:{whatsapp:true}}],
  ['/api/enquiry',{name:'Another visitor',email:existing.email,phone:existing.phone,message:'Please give me a quote'}],
  ['/api/chat',{message:'Charging information',visitorEmail:existing.email,visitorName:'Unverified chat',sessionId:'protected-test-session',catalogOnly:true}],
  ['/api/bookings',{...booking,email:existing.email,phone:existing.phone,timeSlot:'4:00 PM'}],
 ])assert.ok([200,201].includes((await request(route,{method:'POST',data})).status),route);
 const saved=await Lead.findById(existing._id);
 assert.equal(saved.name,'Protected customer');assert.equal(saved.status,'converted');assert.equal(saved.notes,'Keep staff notes');assert.equal(saved.source,'manual');assert.equal(saved.consent.whatsapp,false);assert.equal(saved.automationPaused,true);
});
test('concurrent retries of the same chat turn return one answer and one stored message pair',async()=>{
 const payload={message:'How do I charge an EV?',sessionId:'concurrent-turn-session',messageId:'same-turn-id',catalogOnly:true};
 const results=await Promise.all([1,2,3].map(()=>request('/api/chat',{method:'POST',data:payload})));
 assert.ok(results.every(r=>r.status===200),JSON.stringify(results.map(r=>r.status)));
 assert.equal(new Set(results.map(r=>r.body.response)).size,1);
 const session=await mongoose.model('ChatSession').findOne({sessionId:payload.sessionId});assert.equal(session.messages.length,2);
 assert.equal(await mongoose.model('ChatSheetEvent').countDocuments({sessionId:payload.sessionId}),1);
});

test('website voice booking persists once, is separately filterable, and staff access stays protected', async()=>{
 const capability=await request('/api/voice/session',{method:'POST',data:{}});assert.equal(capability.status,200);
 const headers={'X-EV-Voice-Session':capability.body.token};
 const data={...booking,phone:'9876543234',email:'voice-intake@example.com',timeSlot:'14:00',customerConfirmed:true,conversationId:'conv_voice_integration_123',consent:{privacyAccepted:true,emailUpdates:false}};
 assert.equal((await request('/api/voice/website-bookings',{method:'POST',headers,data:{...data,customerConfirmed:false}})).status,400);
 assert.equal((await request('/api/voice/website-bookings',{method:'POST',headers:{'X-EV-Voice-Session':ownerToken},data})).status,401);
 const responses=await Promise.all([1,2,3].map(()=>request('/api/voice/website-bookings',{method:'POST',headers,data})));
 assert.ok(responses.every(r=>[200,201].includes(r.status)),JSON.stringify(responses.map(r=>({status:r.status,body:r.body}))));
 assert.equal(new Set(responses.map(r=>r.body.booking.bookingCode)).size,1);assert.equal(responses[0].body.booking.status,'pending');assert.equal(responses[0].body.booking.phone,undefined);
 const voice=await request('/api/bookings?source=elevenlabs',{token:ownerToken});assert.equal(voice.status,200);assert.equal(voice.body.total,1);assert.equal(voice.body.bookings[0].voiceTransport,'website-sdk');assert.equal(voice.body.bookings[0].voiceConversationId,data.conversationId);assert.equal(voice.body.bookings[0].sheetSync.status,'queued');assert.equal(voice.body.bookings[0].timeSlot,'2:00 PM');
 const changed=await request('/api/voice/website-bookings',{method:'POST',headers,data:{...data,vehicle:'Other EV'}});assert.equal(changed.status,409);
 const web=await request('/api/bookings?source=website',{token:ownerToken});assert.ok(web.body.bookings.every(b=>b.source!=='elevenlabs'));
 assert.equal((await request('/api/bookings?source=elevenlabs',{token:viewerToken})).status,403);
 assert.equal((await request('/api/bookings?source[$ne]=website',{token:ownerToken})).status,400);
 assert.equal(await mongoose.model('Lead').countDocuments({email:data.email}),1);
});

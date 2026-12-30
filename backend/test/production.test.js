const test = require('node:test');
const assert = require('node:assert/strict');
const { scope } = require('../services/tenancy');
const { issueSession, verifySession } = require('../services/conversation');
const { eligible, receiptPredecessors, sendNotification, equalSecret } = require('../services/followUps');
const { validateLead } = require('../utils/validation');
const secret = 'test-secret-not-used-in-production-12345';

test('tenant scope cannot be overridden by search OR predicates; legacy default only', () => {
  const search = { $or: [{ name: 'A' }, { name: 'B' }] };
  assert.deepEqual(scope('dealer-b', search), { $and: [{ dealershipId:'dealer-b' }, search] });
  assert.deepEqual(scope('default', search).$and[0], { $or: [{ dealershipId:'default' }, { dealershipId:{ $exists:false } }] });
  assert.throws(() => scope({$ne:'anything'}));
});
test('signed conversation is tenant-bound, cannot act as manager, and rejects tampering', () => {
  const s = issueSession(secret,'a');
  assert.equal(verifySession(s.sessionToken,secret,'a'),s.sessionId);
  assert.throws(() => verifySession(s.sessionToken,secret,'b'));
  assert.throws(() => verifySession(s.sessionToken+'x',secret,'a'));
  assert.throws(() => verifySession(require('jsonwebtoken').sign({userId:'admin'},secret),secret,'a'));
});
test('automation requires explicit channel consent, active lead and true booleans', () => {
  const lead = { email:'person@example.com', phone:'9876543210', status:'new', consent:{ email:true, whatsapp:false } };
  assert.equal(eligible(lead,'email'),true);
  assert.equal(eligible(lead,'whatsapp'),false);
  assert.equal(eligible({...lead,automationPaused:true},'email'),false);
  assert.equal(eligible({...lead,status:'lost'},'email'),false);
  assert.equal(validateLead({name:'Test Lead',email:'x@example.com',consent:{email:'true'}}).value.consent.email,false);
  assert.ok(validateLead({name:'Test Lead',email:'a@example.com,b@example.com'}).errors.length);
});
test('provider state is monotonic and secret checking fails closed', () => {
  assert.ok(receiptPredecessors('delivered').includes('sent'));
  assert.ok(!receiptPredecessors('sent').includes('delivered'));
  assert.ok(!receiptPredecessors('failed').includes('read'));
  assert.equal(equalSecret(secret,secret),true);
  assert.equal(equalSecret('short','short'),false);
  assert.equal(equalSecret(undefined,secret),false);
});
test('email sender distinguishes provider acceptance, acknowledgment, and ambiguous timeouts', async () => {
  const old = {...process.env};
  process.env.PUBLIC_DEALERSHIP_ID='default';process.env.N8N_FOLLOWUP_WEBHOOK_URL='https://example.invalid/webhook';process.env.N8N_FOLLOWUP_SECRET=secret;
  try {
    const lead = { _id:'fake',dealershipId:'default', name:'Test', email:'test@example.com',followUp:{channel:'email',eventId:'event-1',message:'hello'} };
    let payload;
    const ok = await sendNotification(lead,{post:async (url,data)=>{payload=data;return {data:{eventId:'event-1',status:'sent',providerId:'msg_1'}};}});
    assert.equal(payload.data.email,lead.email);
    assert.equal(ok.status,'sent'); assert.equal(ok.providerId,'msg_1');
    assert.equal((await sendNotification(lead,{post:async()=>({data:{accepted:true}})})).status,'unknown');
    assert.equal((await sendNotification(lead,{post:async()=>{throw new Error('timeout')}})).status,'unknown');
    assert.equal((await sendNotification({...lead,dealershipId:'other'},{post:async()=>{throw new Error('must not run')}})).status,'failed');
  } finally { for(const key of ['PUBLIC_DEALERSHIP_ID','N8N_FOLLOWUP_WEBHOOK_URL','N8N_FOLLOWUP_SECRET']) old[key]===undefined?delete process.env[key]:process.env[key]=old[key]; }
});

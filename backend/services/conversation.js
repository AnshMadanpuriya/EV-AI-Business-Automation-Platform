const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { publicDealership } = require('./tenancy');
function issueSession(secret, tenant = publicDealership()) {
  const sessionId = 's_' + crypto.randomUUID();
  return { sessionId, sessionToken: jwt.sign({ purpose: 'ev-chat', sessionId, tenant }, secret, { expiresIn: '12h', algorithm: 'HS256' }) };
}
function verifySession(token, secret, tenant = publicDealership()) {
  if (typeof token !== 'string') throw new Error('Missing session token');
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (payload.purpose !== 'ev-chat' || payload.tenant !== tenant || !/^s_[a-f0-9-]{36}$/.test(payload.sessionId || '')) throw new Error('Invalid conversation session');
  return payload.sessionId;
}
module.exports = { issueSession, verifySession };

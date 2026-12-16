const {
  test
} = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const {
  createVoiceBookingSession
} = require('../middleware/voiceBookingSession');
const secret = 'test-session-secret-not-production-123456789';
function response() {
  return {
    code: 200,
    set() {
      return this;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}
test('voice capabilities grant only one pending intake key; login tokens and tampering cannot act as a voice session', () => {
  const api = createVoiceBookingSession(secret),
    res = response();
  api.issue({}, res);
  assert.ok(res.body.token);
  assert.equal(res.body.expiresIn, 7200);
  const request = {
    get: () => res.body.token
  };
  let calls = 0;
  api.authenticate(request, response(), () => calls++);
  const key = request.bookingKey;
  api.authenticate(request, response(), () => calls++);
  assert.equal(request.bookingSource, 'elevenlabs');
  assert.equal(request.bookingKey, key);
  assert.equal(request.voiceTransport, 'website-sdk');
  assert.equal(calls, 2);
  const second = response();
  api.issue({}, second);
  const other = {
    get: () => second.body.token
  };
  api.authenticate(other, response(), () => {});
  assert.notEqual(other.bookingKey, key);
  for (const token of [null, 'bad-token', res.body.token + 'x', jwt.sign({
    role: 'admin'
  }, secret), jwt.sign({
    purpose: 'ev-voice-booking-intake'
  }, secret, {
    audience: 'ev-voice-booking-intake',
    issuer: 'ev-showroom',
    expiresIn: -1,
    jwtid: 'expired'
  })]) {
    const r = response();
    api.authenticate({
      get: () => token
    }, r, () => {
      throw Error('must reject');
    });
    assert.equal(r.code, 401);
    assert.doesNotMatch(JSON.stringify(r.body), /secret|jwt malformed/);
  }
});

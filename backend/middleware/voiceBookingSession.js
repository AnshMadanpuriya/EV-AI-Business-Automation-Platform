const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const PURPOSE = 'ev-voice-booking-intake';
function createVoiceBookingSession(secret) {
  return {
    issue(req, res) {
      const token = jwt.sign({
        purpose: PURPOSE
      }, secret, {
        algorithm: 'HS256',
        audience: PURPOSE,
        issuer: 'ev-showroom',
        jwtid: crypto.randomUUID(),
        expiresIn: '2h'
      });
      res.set('Cache-Control', 'no-store');
      res.json({
        success: true,
        token,
        expiresIn: 7200
      });
    },
    authenticate(req, res, next) {
      try {
        const token = req.get('X-EV-Voice-Session');
        if (typeof token !== 'string' || token.length > 2000) throw Error('invalid');
        const claim = jwt.verify(token, secret, {
          algorithms: ['HS256'],
          audience: PURPOSE,
          issuer: 'ev-showroom'
        });
        if (claim.purpose !== PURPOSE || typeof claim.jti !== 'string') throw Error('invalid');
        req.bookingSource = 'elevenlabs';
        req.bookingKey = `voice-web:${crypto.createHash('sha256').update(claim.jti).digest('hex')}`;
        req.voiceTransport = 'website-sdk';
        next();
      } catch {
        res.status(401).json({
          success: false,
          message: 'Voice booking session expired. Start a new call before submitting. No new booking was confirmed.'
        });
      }
    }
  };
}
module.exports = {
  createVoiceBookingSession
};

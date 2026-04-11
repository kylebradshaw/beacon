'use strict';

const crypto = require('crypto');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function sign(seed, iat, exp) {
  const payload = `${iat}:${exp}`;
  const sig = crypto
    .createHmac('sha256', Buffer.from(seed, 'hex'))
    .update('token:' + payload)
    .digest('base64url');
  return `${payload}:${sig}`;
}

function verify(seed, tokenString, now) {
  if (typeof tokenString !== 'string') {
    return { valid: false, reason: 'malformed' };
  }

  const parts = tokenString.split(':');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed' };
  }

  const [iatStr, expStr, sig] = parts;
  const iat = Number(iatStr);
  const exp = Number(expStr);

  if (!Number.isFinite(iat) || !Number.isFinite(exp)) {
    return { valid: false, reason: 'malformed' };
  }

  if (now >= exp) {
    return { valid: false, reason: 'expired' };
  }

  const expectedSig = crypto
    .createHmac('sha256', Buffer.from(seed, 'hex'))
    .update('token:' + `${iatStr}:${expStr}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: 'signature_mismatch' };
  }

  return { valid: true };
}

module.exports = { sign, verify, TOKEN_TTL_MS };

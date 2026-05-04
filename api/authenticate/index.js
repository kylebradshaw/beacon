const { deriveCodeForDate } = require('./lib/code-derivation');
const { sign, TOKEN_TTL_MS } = require('./lib/token');

module.exports = async function (context, req) {
  const password = req.body?.password;
  const seed = process.env.AUTH_SEED;

  if (!seed) {
    context.res = {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Auth not configured' },
    };
    return;
  }

  if (typeof password !== 'string' || password.length === 0) {
    context.res = {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid code' },
    };
    return;
  }

  const expected = deriveCodeForDate(seed, new Date());
  // Normalize: strip dashes, uppercase — accepts "abcd-efgh", "ABCDEFGH", "abcdefgh", etc.
  const normalizedInput = password.trim().toUpperCase().replace(/-/g, '');
  const normalizedExpected = expected.replace(/-/g, '');

  const crypto = require('crypto');
  const inputBuf = Buffer.from(normalizedInput);
  const expectedBuf = Buffer.from(normalizedExpected);
  const valid =
    inputBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(inputBuf, expectedBuf);

  if (valid) {
    const iat = Date.now();
    const exp = iat + TOKEN_TTL_MS;
    const token = sign(seed, iat, exp);
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { token },
    };
  } else {
    context.res = {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid code' },
    };
  }
};

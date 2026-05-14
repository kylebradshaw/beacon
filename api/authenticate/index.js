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

  const crypto = require('crypto');

  function constantTimeEqual(a, b) {
    const aBuf = Buffer.from(a);
    const bBuf = Buffer.from(b);
    return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
  }

  const dailyExpected = deriveCodeForDate(seed, new Date());
  // Normalize: strip dashes, uppercase — accepts "abcd-efgh", "ABCDEFGH", "abcdefgh", etc.
  const normalizedInput = password.trim().toUpperCase().replace(/-/g, '');
  const normalizedDaily = dailyExpected.replace(/-/g, '');
  const matchesDaily = constantTimeEqual(normalizedInput, normalizedDaily);

  // Static long-lived bypass code, configured via EGG_CODE env var (server-only).
  const staticCode = process.env.EGG_CODE;
  const matchesStatic =
    typeof staticCode === 'string' &&
    staticCode.length > 0 &&
    constantTimeEqual(password.trim(), staticCode.trim());

  const valid = matchesDaily || matchesStatic;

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

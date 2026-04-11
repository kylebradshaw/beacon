const crypto = require('crypto');

module.exports = async function (context, req) {
  const password = req.body?.password;
  const expected = process.env.AUTH_PASSWORD;

  if (!expected) {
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
      body: { error: 'Invalid password' },
    };
    return;
  }

  const pwBuf = Buffer.from(password);
  const expectedBuf = Buffer.from(expected);
  const valid =
    pwBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(pwBuf, expectedBuf);

  if (valid) {
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { authenticated: true },
    };
  } else {
    context.res = {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid password' },
    };
  }
};

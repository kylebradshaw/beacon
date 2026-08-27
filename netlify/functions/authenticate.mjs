// Netlify port of api/authenticate (Azure Functions original).
// Auth logic lives in api/authenticate/lib and stays shared with the tests.
import crypto from 'node:crypto';
import { deriveCodeForDate } from '../../api/authenticate/lib/code-derivation.js';
import { sign, TOKEN_TTL_MS } from '../../api/authenticate/lib/token.js';

export const config = { path: '/api/authenticate' };

function constantTimeEqual(a, b) {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async (req) => {
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const seed = process.env.AUTH_SEED;
  if (!seed) {
    return json(500, { error: 'Auth not configured' });
  }

  let password;
  try {
    ({ password } = await req.json());
  } catch {
    password = undefined;
  }

  if (typeof password !== 'string' || password.length === 0) {
    return json(401, { error: 'Invalid code' });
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

  if (matchesDaily || matchesStatic) {
    const iat = Date.now();
    const exp = iat + TOKEN_TTL_MS;
    return json(200, { token: sign(seed, iat, exp) });
  }

  return json(401, { error: 'Invalid code' });
};

const { sign, verify, TOKEN_TTL_MS } = require('./token');

const SEED = 'a'.repeat(64);
const SEED_B = 'b'.repeat(64);

describe('token', () => {
  it('sign/verify round-trip succeeds', () => {
    const now = Date.now();
    const token = sign(SEED, now, now + TOKEN_TTL_MS);
    const result = verify(SEED, token, now);
    expect(result).toEqual({ valid: true });
  });

  it('rejects token signed with a different seed', () => {
    const now = Date.now();
    const token = sign(SEED, now, now + TOKEN_TTL_MS);
    const result = verify(SEED_B, token, now);
    expect(result).toEqual({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects expired token', () => {
    const now = Date.now();
    const iat = now - TOKEN_TTL_MS - 1000;
    const exp = now - 1000;
    const token = sign(SEED, iat, exp);
    const result = verify(SEED, token, now);
    expect(result).toEqual({ valid: false, reason: 'expired' });
  });

  it('rejects tampered payload', () => {
    const now = Date.now();
    const token = sign(SEED, now, now + TOKEN_TTL_MS);
    const parts = token.split(':');
    parts[1] = String(Number(parts[1]) + 86400000);
    const tampered = parts.join(':');
    const result = verify(SEED, tampered, now);
    expect(result).toEqual({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects malformed token (not a string)', () => {
    expect(verify(SEED, null, Date.now())).toEqual({ valid: false, reason: 'malformed' });
    expect(verify(SEED, undefined, Date.now())).toEqual({ valid: false, reason: 'malformed' });
    expect(verify(SEED, 123, Date.now())).toEqual({ valid: false, reason: 'malformed' });
  });

  it('rejects malformed token (wrong number of parts)', () => {
    expect(verify(SEED, 'abc:def', Date.now())).toEqual({ valid: false, reason: 'malformed' });
    expect(verify(SEED, 'single', Date.now())).toEqual({ valid: false, reason: 'malformed' });
  });

  it('rejects token with non-numeric timestamps', () => {
    expect(verify(SEED, 'foo:bar:baz', Date.now())).toEqual({ valid: false, reason: 'malformed' });
  });

  it('token exactly at exp boundary is expired', () => {
    const now = Date.now();
    const exp = now + 1000;
    const token = sign(SEED, now, exp);
    expect(verify(SEED, token, exp)).toEqual({ valid: false, reason: 'expired' });
    expect(verify(SEED, token, exp - 1)).toEqual({ valid: true });
  });

  it('TOKEN_TTL_MS is 24 hours', () => {
    expect(TOKEN_TTL_MS).toBe(86400000);
  });
});

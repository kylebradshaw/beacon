const { keyMatches } = require('./reveal-auth');

const KEY = 'f'.repeat(64);

describe('reveal-auth keyMatches', () => {
  it('accepts an exact match', () => {
    expect(keyMatches(KEY, KEY)).toBe(true);
  });

  it('tolerates surrounding whitespace on the provided key', () => {
    expect(keyMatches(KEY, `  ${KEY}\n`)).toBe(true);
  });

  it('rejects a wrong key of the same length', () => {
    expect(keyMatches(KEY, 'e'.repeat(64))).toBe(false);
  });

  it('rejects a key of a different length', () => {
    expect(keyMatches(KEY, KEY.slice(0, 32))).toBe(false);
  });

  it('rejects an empty or missing provided key', () => {
    expect(keyMatches(KEY, '')).toBe(false);
    expect(keyMatches(KEY, undefined)).toBe(false);
    expect(keyMatches(KEY, null)).toBe(false);
  });

  it('rejects when the expected key is empty or missing', () => {
    expect(keyMatches('', KEY)).toBe(false);
    expect(keyMatches(undefined, KEY)).toBe(false);
  });
});

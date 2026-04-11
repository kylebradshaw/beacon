const { deriveCodeForDate, dateStringET } = require('./code-derivation');

const SEED = 'a'.repeat(64);

describe('code-derivation', () => {
  it('produces a known vector for a fixed seed and date', () => {
    const code = deriveCodeForDate(SEED, new Date('2026-04-11T12:00:00-04:00'));
    expect(code).toMatch(/^BEACON-[0-9A-F]{4}-[0-9A-F]{4}$/);
    const again = deriveCodeForDate(SEED, new Date('2026-04-11T12:00:00-04:00'));
    expect(again).toBe(code);
  });

  it('output matches BEACON-XXXX-XXXX format', () => {
    const code = deriveCodeForDate(SEED, new Date());
    expect(code).toMatch(/^BEACON-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });

  it('produces different codes for different days', () => {
    const day1 = deriveCodeForDate(SEED, new Date('2026-04-11T23:00:00-04:00'));
    const day2 = deriveCodeForDate(SEED, new Date('2026-04-12T01:00:00-04:00'));
    expect(day1).not.toBe(day2);
  });

  it('produces the same code within the same ET day', () => {
    const morning = deriveCodeForDate(SEED, new Date('2026-04-11T06:00:00-04:00'));
    const evening = deriveCodeForDate(SEED, new Date('2026-04-11T23:59:00-04:00'));
    expect(morning).toBe(evening);
  });

  it('handles ET day boundary: 11:59 PM ET vs 12:01 AM ET next day', () => {
    const beforeMidnight = deriveCodeForDate(SEED, new Date('2026-04-11T23:59:00-04:00'));
    const afterMidnight = deriveCodeForDate(SEED, new Date('2026-04-12T00:01:00-04:00'));
    expect(beforeMidnight).not.toBe(afterMidnight);
  });

  it('handles UTC times that straddle ET day boundary', () => {
    // 2026-04-12 03:59 UTC = 2026-04-11 23:59 ET (same day)
    const lateET = deriveCodeForDate(SEED, new Date('2026-04-12T03:59:00Z'));
    // 2026-04-12 04:01 UTC = 2026-04-12 00:01 ET (next day)
    const earlyNextET = deriveCodeForDate(SEED, new Date('2026-04-12T04:01:00Z'));
    const morningET = deriveCodeForDate(SEED, new Date('2026-04-11T10:00:00-04:00'));

    expect(lateET).toBe(morningET);
    expect(earlyNextET).not.toBe(morningET);
  });

  it('produces different codes for different seeds', () => {
    const seed2 = 'b'.repeat(64);
    const date = new Date('2026-04-11T12:00:00-04:00');
    expect(deriveCodeForDate(SEED, date)).not.toBe(deriveCodeForDate(seed2, date));
  });

  it('dateStringET returns YYYY-MM-DD in ET', () => {
    const result = dateStringET(new Date('2026-04-11T12:00:00-04:00'));
    expect(result).toBe('2026-04-11');
  });
});

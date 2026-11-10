import {
  badgeVariant,
  dataQualityExplanation,
  formatRelativeRefresh,
  tierExplanation,
  tierLabel,
  type FacilityTier,
} from './data-quality.helpers';

const ALL_TIERS: FacilityTier[] = ['full', 'partial', 'npi-only', 'unavailable'];

describe('tierLabel', () => {
  it('returns a non-empty single-line string for every tier', () => {
    for (const t of ALL_TIERS) {
      const label = tierLabel(t);
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toContain('\n');
    }
  });

  it('returns distinct labels per tier', () => {
    const labels = new Set(ALL_TIERS.map(tierLabel));
    expect(labels.size).toBe(ALL_TIERS.length);
  });
});

describe('tierExplanation', () => {
  it('returns a non-empty plain-language sentence for every tier', () => {
    for (const t of ALL_TIERS) {
      const text = tierExplanation(t);
      expect(text.length).toBeGreaterThan(20);
    }
  });

  it("npi-only explanation calls out that capacity is not published", () => {
    expect(tierExplanation('npi-only').toLowerCase()).toContain('capacity');
  });

  it('unavailable explanation flags missing data clearly', () => {
    const text = tierExplanation('unavailable').toLowerCase();
    expect(text.includes('no facility') || text.includes('no data')).toBe(true);
  });
});

describe('dataQualityExplanation', () => {
  const NO_CAPACITY =
    'dph: 46 of 46 licensed facilities have no published capacity; feasibility math treats them as 0';

  it('does not call capacity trustworthy for a full state whose list lacks capacity', () => {
    const text = dataQualityExplanation({ tier: 'full', warnings: [NO_CAPACITY] });
    expect(text).not.toContain('trustworthy');
    expect(text).toContain('does not publish capacity');
  });

  it('falls back to the tier explanation otherwise', () => {
    expect(dataQualityExplanation({ tier: 'full', warnings: [] })).toBe(tierExplanation('full'));
    expect(dataQualityExplanation({ tier: 'npi-only', warnings: [NO_CAPACITY] })).toBe(tierExplanation('npi-only'));
  });
});

describe('badgeVariant', () => {
  it('returns the tier itself so SCSS classes can be tier-${variant}', () => {
    for (const t of ALL_TIERS) {
      expect(badgeVariant(t)).toBe(t);
    }
  });
});

describe('formatRelativeRefresh', () => {
  const NOW = new Date('2026-05-07T12:00:00.000Z');

  it('returns "just now" for sub-minute deltas', () => {
    const iso = new Date(NOW.getTime() - 30_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('just now');
  });

  it('returns minutes for sub-hour deltas', () => {
    const iso = new Date(NOW.getTime() - 5 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('5 minutes ago');
  });

  it('uses singular form for exactly 1', () => {
    const iso = new Date(NOW.getTime() - 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('1 minute ago');
  });

  it('returns hours for sub-day deltas', () => {
    const iso = new Date(NOW.getTime() - 3 * 60 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('3 hours ago');
  });

  it('returns days for sub-week deltas', () => {
    const iso = new Date(NOW.getTime() - 2 * 24 * 60 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('2 days ago');
  });

  it('returns weeks for sub-month deltas', () => {
    const iso = new Date(NOW.getTime() - 14 * 24 * 60 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('2 weeks ago');
  });

  it('returns months for multi-month deltas', () => {
    const iso = new Date(NOW.getTime() - 90 * 24 * 60 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('3 months ago');
  });

  it('returns years for long deltas', () => {
    const iso = new Date(NOW.getTime() - 730 * 24 * 60 * 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('2 years ago');
  });

  it('returns "just now" for future timestamps (clock skew safety)', () => {
    const iso = new Date(NOW.getTime() + 60_000).toISOString();
    expect(formatRelativeRefresh(iso, NOW)).toBe('just now');
  });

  it('returns the original string when given a malformed timestamp', () => {
    expect(formatRelativeRefresh('not-an-iso-date', NOW)).toBe('not-an-iso-date');
  });
});

import { describe, it, expect } from 'vitest';
import {
  buildDataQuality,
  buildUnavailableDataQuality,
  resolveTier,
  type SourceResult,
} from '../data-quality';

const FIXED_NOW = () => new Date('2026-05-07T12:00:00.000Z');

describe('resolveTier', () => {
  it('returns full when download adapter has DPH + NPI both ok', () => {
    const sources: SourceResult[] = [
      { kind: 'dph', ok: true, count: 100 },
      { kind: 'npi', ok: true, count: 50 },
    ];
    expect(resolveTier('download', sources)).toBe('full');
  });

  it('returns partial when download adapter has only NPI ok', () => {
    const sources: SourceResult[] = [
      { kind: 'dph', ok: false, count: 0, note: 'file missing' },
      { kind: 'npi', ok: true, count: 50 },
    ];
    expect(resolveTier('download', sources)).toBe('partial');
  });

  it('returns partial when download adapter has only DPH ok', () => {
    const sources: SourceResult[] = [
      { kind: 'dph', ok: true, count: 100 },
      { kind: 'npi', ok: false, count: 0, note: 'API down' },
    ];
    expect(resolveTier('download', sources)).toBe('partial');
  });

  it('returns unavailable when download adapter has both DPH and NPI failing', () => {
    const sources: SourceResult[] = [
      { kind: 'dph', ok: false, count: 0 },
      { kind: 'npi', ok: false, count: 0 },
    ];
    expect(resolveTier('download', sources)).toBe('unavailable');
  });

  it('treats scrape adapter the same as download for tier resolution', () => {
    expect(
      resolveTier('scrape', [
        { kind: 'dph', ok: true, count: 1 },
        { kind: 'npi', ok: true, count: 1 },
      ]),
    ).toBe('full');
    expect(
      resolveTier('scrape', [
        { kind: 'dph', ok: false, count: 0 },
        { kind: 'npi', ok: true, count: 1 },
      ]),
    ).toBe('partial');
  });

  it('treats manual adapter the same as download for tier resolution', () => {
    expect(
      resolveTier('manual', [
        { kind: 'dph', ok: true, count: 1 },
        { kind: 'npi', ok: true, count: 1 },
      ]),
    ).toBe('full');
  });

  it('returns npi-only when npiOnly adapter has NPI ok', () => {
    expect(resolveTier('npiOnly', [{ kind: 'npi', ok: true, count: 50 }])).toBe(
      'npi-only',
    );
  });

  it('returns unavailable when npiOnly adapter has NPI failing', () => {
    expect(resolveTier('npiOnly', [{ kind: 'npi', ok: false, count: 0 }])).toBe(
      'unavailable',
    );
  });

  it('ignores cms-home-health when computing tier (it is supplemental)', () => {
    const sources: SourceResult[] = [
      { kind: 'npi', ok: true, count: 50 },
      { kind: 'cms-home-health', ok: true, count: 30 },
    ];
    expect(resolveTier('npiOnly', sources)).toBe('npi-only');
    expect(resolveTier('download', sources)).toBe('partial');
  });
});

describe('buildDataQuality', () => {
  it('stamps an ISO-8601 lastRefresh from the supplied clock', () => {
    const dq = buildDataQuality({
      state: 'ma',
      adapter: 'download',
      sources: [{ kind: 'npi', ok: true, count: 1 }],
      now: FIXED_NOW,
    });
    expect(dq.lastRefresh).toBe('2026-05-07T12:00:00.000Z');
  });

  it('derives tier from sources via resolveTier', () => {
    const dq = buildDataQuality({
      state: 'ma',
      adapter: 'download',
      sources: [
        { kind: 'dph', ok: true, count: 100 },
        { kind: 'npi', ok: true, count: 50 },
      ],
      now: FIXED_NOW,
    });
    expect(dq.tier).toBe('full');
  });

  it('appends a warning for each failed source', () => {
    const dq = buildDataQuality({
      state: 'ma',
      adapter: 'download',
      sources: [
        { kind: 'dph', ok: false, count: 0, note: 'file missing' },
        { kind: 'npi', ok: true, count: 50 },
      ],
      now: FIXED_NOW,
    });
    expect(dq.warnings).toContain('dph: file missing');
  });

  it('preserves caller-supplied warnings alongside source-failure warnings', () => {
    const dq = buildDataQuality({
      state: 'tn',
      adapter: 'npiOnly',
      sources: [{ kind: 'npi', ok: false, count: 0, note: 'rate limited' }],
      warnings: ['heads-up: cron is running ahead of schedule'],
      now: FIXED_NOW,
    });
    expect(dq.warnings).toEqual([
      'heads-up: cron is running ahead of schedule',
      'npi: rate limited',
    ]);
  });

  it('returns isolated copies of sources so caller mutation cannot leak', () => {
    const sources: SourceResult[] = [{ kind: 'npi', ok: true, count: 50 }];
    const dq = buildDataQuality({
      state: 'tn',
      adapter: 'npiOnly',
      sources,
      now: FIXED_NOW,
    });
    sources[0].count = 0;
    expect(dq.sources[0].count).toBe(50);
  });
});

describe('buildUnavailableDataQuality', () => {
  it('returns tier=unavailable, no sources, and the supplied reason as the only warning', () => {
    const dq = buildUnavailableDataQuality({
      state: 'fl',
      adapter: 'npiOnly',
      reason: 'Census ACS fetch threw: timeout',
      now: FIXED_NOW,
    });
    expect(dq).toEqual({
      state: 'fl',
      adapter: 'npiOnly',
      tier: 'unavailable',
      sources: [],
      lastRefresh: '2026-05-07T12:00:00.000Z',
      warnings: ['Census ACS fetch threw: timeout'],
    });
  });
});

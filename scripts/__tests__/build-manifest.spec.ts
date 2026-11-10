import { describe, it, expect } from 'vitest';
import { buildManifest, buildStateEntry, validateManifest } from '../build-manifest';
import { ALL_STATE_KEYS, STATE_REGISTRY } from '../state-registry';

const FIXED_NOW = () => new Date('2026-05-07T12:00:00.000Z');

describe('buildStateEntry', () => {
  it('emits URL paths derived from the registry entry filenames', () => {
    const entry = buildStateEntry('ma', '/assets/data');
    const reg = STATE_REGISTRY.ma;
    expect(entry.urls.tracts).toBe(`/assets/data/${reg.tractFile}`);
    expect(entry.urls.facilities).toBe(`/assets/data/${reg.facilityFile}`);
    expect(entry.urls.physicians).toBe(`/assets/data/${reg.physicianFile}`);
    expect(entry.urls.dataQuality).toBe(`/assets/data/${reg.dataQualityFile}`);
  });

  it('reports hasArtifacts only for loaded states', () => {
    expect(buildStateEntry('ma', '/x').hasArtifacts).toBe(true);
    expect(buildStateEntry('oh', '/x').hasArtifacts).toBe(true);
    expect(buildStateEntry('fl', '/x').hasArtifacts).toBe(false);
  });

  it('reports hasArtifacts=false for a disabled state that still has artifacts', () => {
    expect(STATE_REGISTRY.tn.hasArtifacts).toBe(true);
    expect(buildStateEntry('tn', '/x').hasArtifacts).toBe(false);
  });

  it('uses cloud-style base URL verbatim', () => {
    const base = 'https://example.blob.core.windows.net/v/123';
    const entry = buildStateEntry('ma', base);
    expect(entry.urls.tracts.startsWith(`${base}/`)).toBe(true);
  });

  it('reads tier and lastRefresh from the per-state data-quality manifest when present', () => {
    // ma-data-quality.json + tn-data-quality.json are committed fixtures
    const ma = buildStateEntry('ma', '/x');
    expect(ma.tier).toBe('full');
    expect(ma.lastRefresh).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const tn = buildStateEntry('tn', '/x');
    expect(tn.tier).toBe('npi-only');
  });

  it('returns "unknown" tier and null lastRefresh for states with no data-quality file', () => {
    const fl = buildStateEntry('fl', '/x');
    expect(fl.tier).toBe('unknown');
    expect(fl.lastRefresh).toBeNull();
    expect(fl.warnings).toEqual([]);
  });
});

describe('buildManifest', () => {
  it('contains an entry for every registered state', () => {
    const m = buildManifest({ baseUrl: '/assets/data', now: FIXED_NOW });
    for (const k of ALL_STATE_KEYS) {
      expect(m.states[k]).toBeDefined();
      expect(m.states[k].state).toBe(k);
    }
  });

  it('uses the supplied baseUrl', () => {
    const m = buildManifest({ baseUrl: 'https://x.example/y', now: FIXED_NOW });
    expect(m.baseUrl).toBe('https://x.example/y');
    expect(m.states['ma']!.urls.tracts.startsWith('https://x.example/y/')).toBe(true);
  });

  it('records the build timestamp in ISO-8601', () => {
    const m = buildManifest({ baseUrl: '/x', now: FIXED_NOW });
    expect(m.generatedAt).toBe('2026-05-07T12:00:00.000Z');
  });

  it('embeds a tiles.tracts URL pointing at the PMTiles archive', () => {
    const m = buildManifest({ baseUrl: '/assets/data', now: FIXED_NOW });
    expect(m.tiles.tracts).toContain('tracts.pmtiles');
  });
});

describe('validateManifest', () => {
  function valid() {
    return buildManifest({ baseUrl: '/x', now: FIXED_NOW });
  }

  it('passes a freshly-built manifest', () => {
    expect(() => validateManifest(valid())).not.toThrow();
  });

  it('rejects a missing version', () => {
    const m = valid() as unknown as Record<string, unknown>;
    delete m['version'];
    expect(() => validateManifest(m)).toThrow(/version/);
  });

  it('rejects a malformed generatedAt timestamp', () => {
    const m = valid() as unknown as Record<string, unknown>;
    m['generatedAt'] = 'not-a-date';
    expect(() => validateManifest(m)).toThrow(/generatedAt/);
  });

  it('rejects a state entry missing its urls', () => {
    const m = valid() as unknown as { states: Record<string, Record<string, unknown>> };
    delete m.states['ma']!['urls'];
    expect(() => validateManifest(m)).toThrow(/ma\.urls/);
  });

  it('rejects a state entry whose state field does not match the key', () => {
    const m = valid() as unknown as { states: Record<string, Record<string, unknown>> };
    m.states['ma']!['state'] = 'wrong-key';
    expect(() => validateManifest(m)).toThrow(/ma\.state/);
  });

  it('rejects a non-string url field', () => {
    const m = valid() as unknown as {
      states: Record<string, { urls: Record<string, unknown> }>;
    };
    m.states['ma']!.urls['tracts'] = 123;
    expect(() => validateManifest(m)).toThrow(/tracts/);
  });
});

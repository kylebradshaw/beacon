import { describe, it, expect } from 'vitest';
import {
  STATE_REGISTRY,
  ALL_STATE_KEYS,
  LOADED_STATE_KEYS,
  loadedStateKeys,
  type StateEntry,
  type StateKey,
} from '../state-registry';
import { BEACON_CONFIG } from '../../src/app/beacon.config';

describe('StateRegistry', () => {
  it('contains all 50 states + DC', () => {
    expect(ALL_STATE_KEYS).toHaveLength(51);
    expect(ALL_STATE_KEYS).toContain('ma');
    expect(ALL_STATE_KEYS).toContain('tn');
    expect(ALL_STATE_KEYS).toContain('dc');
    expect(ALL_STATE_KEYS).toContain('ca');
    expect(ALL_STATE_KEYS).toContain('hi');
    expect(ALL_STATE_KEYS).toContain('ak');
  });

  it('LOADED_STATE_KEYS lists states with hasArtifacts=true that are not disabled (currently IL + MA + OH)', () => {
    expect(LOADED_STATE_KEYS).toContain('il');
    expect(LOADED_STATE_KEYS).toContain('ma');
    expect(LOADED_STATE_KEYS).toContain('oh');
    expect(LOADED_STATE_KEYS).not.toContain('tn');
    expect(LOADED_STATE_KEYS).toHaveLength(3);
    for (const k of LOADED_STATE_KEYS) {
      expect(STATE_REGISTRY[k].hasArtifacts).toBe(true);
    }
  });

  it('LOADED_STATE_KEYS derives from BEACON_CONFIG.states.disabled', () => {
    expect(LOADED_STATE_KEYS).toEqual(loadedStateKeys(STATE_REGISTRY, BEACON_CONFIG.states.disabled));
  });

  it('MA has correct FIPS, NPI state, and download adapter', () => {
    const ma = STATE_REGISTRY.ma;
    expect(ma.fips).toBe('25');
    expect(ma.npiState).toBe('MA');
    expect(ma.name).toBe('Massachusetts');
    expect(ma.adapter).toBe('download');
    expect(ma.hasArtifacts).toBe(true);
    expect(ma.tractFile).toBe('ma-tracts.geojson');
    expect(ma.facilityFile).toBe('ma-facilities.geojson');
    expect(ma.physicianFile).toBe('ma-physicians.geojson');
    expect(ma.dataQualityFile).toBe('ma-data-quality.json');
  });

  it('TN has correct FIPS, NPI state, and npiOnly adapter', () => {
    const tn = STATE_REGISTRY.tn;
    expect(tn.fips).toBe('47');
    expect(tn.npiState).toBe('TN');
    expect(tn.name).toBe('Tennessee');
    expect(tn.adapter).toBe('npiOnly');
    expect(tn.hasArtifacts).toBe(true);
    expect(tn.tractFile).toBe('tn-tracts.geojson');
  });

  it('every entry has the structural fields the ingest pipeline depends on', () => {
    // Adding a new entry to the registry should be enough for the pipeline
    // to ingest it — no per-state code branching. This guards that contract.
    for (const key of ALL_STATE_KEYS) {
      const e = STATE_REGISTRY[key];
      expect(e.key).toBe(key);
      expect(e.fips).toMatch(/^\d{2}$/);
      expect(e.npiState).toMatch(/^[A-Z]{2}$/);
      expect(e.name.length).toBeGreaterThan(0);
      expect(['download', 'scrape', 'manual', 'npiOnly']).toContain(e.adapter);
      expect(typeof e.hasArtifacts).toBe('boolean');
      expect(e.tractFile).toBe(`${key}-tracts.geojson`);
      expect(e.facilityFile).toBe(`${key}-facilities.geojson`);
      expect(e.physicianFile).toBe(`${key}-physicians.geojson`);
      expect(e.dataQualityFile).toBe(`${key}-data-quality.json`);
    }
  });

  it('newly-registered states default to npiOnly + hasArtifacts=false', () => {
    // Spot-check three states that were not previously in the registry.
    for (const key of ['ca', 'fl', 'tx'] as StateKey[]) {
      const e = STATE_REGISTRY[key];
      expect(e.adapter).toBe('npiOnly');
      expect(e.hasArtifacts).toBe(false);
    }
  });

  it('FIPS codes are unique across the registry', () => {
    const fips = ALL_STATE_KEYS.map((k) => STATE_REGISTRY[k].fips);
    expect(new Set(fips).size).toBe(fips.length);
  });

  it('each state has at least one anchor with lat/lng/zoom', () => {
    for (const key of ALL_STATE_KEYS) {
      const entry = STATE_REGISTRY[key];
      expect(entry.anchors.length).toBeGreaterThan(0);
      for (const anchor of entry.anchors) {
        expect(typeof anchor.lat).toBe('number');
        expect(typeof anchor.lng).toBe('number');
        expect(typeof anchor.zoom).toBe('number');
      }
    }
  });

  it('each state has viewport bounds (north>south, east>west except wrap-around AK)', () => {
    for (const key of ALL_STATE_KEYS) {
      const { bounds } = STATE_REGISTRY[key];
      expect(bounds.north).toBeGreaterThan(bounds.south);
      if (key !== 'ak') {
        expect(bounds.east).toBeGreaterThan(bounds.west);
      }
    }
  });

  it('StateEntry shape exposes adapter for downstream selection', () => {
    // Type-level + runtime check that adapter is part of the public shape —
    // future Phase 4 work routes facility-source through this field.
    const e: StateEntry = STATE_REGISTRY.ma;
    expect(e.adapter).toBeDefined();
  });
});

describe('loadedStateKeys', () => {
  it('excludes disabled keys even when their artifacts are published', () => {
    expect(loadedStateKeys(STATE_REGISTRY, ['tn'])).toEqual(['il', 'ma', 'oh']);
  });

  it('includes TN when the disabled list is empty', () => {
    expect(loadedStateKeys(STATE_REGISTRY, [])).toEqual(['il', 'ma', 'oh', 'tn']);
  });

  it('keeps states with hasArtifacts=false excluded', () => {
    const keys = loadedStateKeys(STATE_REGISTRY, []);
    expect(keys).not.toContain('fl');
    expect(keys).not.toContain('ny');
    for (const k of keys) {
      expect(STATE_REGISTRY[k].hasArtifacts).toBe(true);
    }
  });
});

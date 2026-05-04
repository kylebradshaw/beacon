import { describe, it, expect } from 'vitest';
import { STATE_REGISTRY, ALL_STATE_KEYS } from '../state-registry';

describe('StateRegistry', () => {
  it('contains MA and TN entries', () => {
    expect(ALL_STATE_KEYS).toContain('ma');
    expect(ALL_STATE_KEYS).toContain('tn');
    expect(ALL_STATE_KEYS).toHaveLength(2);
  });

  it('MA has correct FIPS and NPI state', () => {
    const ma = STATE_REGISTRY.ma;
    expect(ma.fips).toBe('25');
    expect(ma.npiState).toBe('MA');
    expect(ma.name).toBe('Massachusetts');
    expect(ma.tractFile).toBe('ma-tracts.geojson');
    expect(ma.facilityFile).toBe('ma-facilities.geojson');
    expect(ma.physicianFile).toBe('ma-physicians.geojson');
  });

  it('TN has correct FIPS and NPI state', () => {
    const tn = STATE_REGISTRY.tn;
    expect(tn.fips).toBe('47');
    expect(tn.npiState).toBe('TN');
    expect(tn.name).toBe('Tennessee');
    expect(tn.tractFile).toBe('tn-tracts.geojson');
    expect(tn.facilityFile).toBe('tn-facilities.geojson');
    expect(tn.physicianFile).toBe('tn-physicians.geojson');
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

  it('each state has viewport bounds', () => {
    for (const key of ALL_STATE_KEYS) {
      const { bounds } = STATE_REGISTRY[key];
      expect(bounds.north).toBeGreaterThan(bounds.south);
      expect(bounds.east).toBeGreaterThan(bounds.west);
    }
  });
});

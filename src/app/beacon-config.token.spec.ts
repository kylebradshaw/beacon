import { TestBed } from '@angular/core/testing';
import { BEACON_CONFIG_TOKEN } from './beacon-config.token';
import { BEACON_CONFIG } from './beacon.config';
import { STATE_REGISTRY } from './state-registry';

describe('BEACON_CONFIG_TOKEN', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('resolves to the shipped BEACON_CONFIG by default', () => {
    expect(TestBed.inject(BEACON_CONFIG_TOKEN)).toBe(BEACON_CONFIG);
  });

  it('ships with the ethnicity data point turned off', () => {
    expect(BEACON_CONFIG.dataPoints.ethnicity).toBe(false);
  });

  it('ships with Tennessee disabled', () => {
    expect(BEACON_CONFIG.states.disabled).toEqual(['tn']);
  });

  it('only disables keys that exist in STATE_REGISTRY', () => {
    for (const key of BEACON_CONFIG.states.disabled) {
      expect(Object.keys(STATE_REGISTRY)).toContain(key);
    }
  });
});

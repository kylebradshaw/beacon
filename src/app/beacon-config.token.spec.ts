import { TestBed } from '@angular/core/testing';
import { BEACON_CONFIG_TOKEN } from './beacon-config.token';
import { BEACON_CONFIG } from './beacon.config';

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
});

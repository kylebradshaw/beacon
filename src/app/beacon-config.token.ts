import { InjectionToken } from '@angular/core';
import { BEACON_CONFIG, type BeaconConfig } from './beacon.config';

export const BEACON_CONFIG_TOKEN = new InjectionToken<BeaconConfig>('BEACON_CONFIG', {
  providedIn: 'root',
  factory: () => BEACON_CONFIG,
});

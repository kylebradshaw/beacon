export type StateKey = 'ma' | 'tn';

export interface AnchorPoint {
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface StateEntry {
  key: StateKey;
  fips: string;
  name: string;
  anchors: AnchorPoint[];
  bounds: { north: number; south: number; east: number; west: number };
  tractFile: string;
  facilityFile: string;
  physicianFile: string;
}

export const STATE_REGISTRY: Record<StateKey, StateEntry> = {
  ma: {
    key: 'ma',
    fips: '25',
    name: 'Massachusetts',
    anchors: [
      { label: 'Golden Way', lat: 42.3765, lng: -71.2356, zoom: 11 },
    ],
    bounds: { north: 42.89, south: 41.18, east: -69.86, west: -73.51 },
    tractFile: 'ma-tracts.geojson',
    facilityFile: 'ma-facilities.geojson',
    physicianFile: 'ma-physicians.geojson',
  },
  tn: {
    key: 'tn',
    fips: '47',
    name: 'Tennessee',
    anchors: [
      { label: 'Monteagle', lat: 35.2401, lng: -85.8394, zoom: 10 },
      { label: 'Tracy City', lat: 35.2612, lng: -85.7361, zoom: 11 },
    ],
    bounds: { north: 36.68, south: 34.98, east: -81.65, west: -90.31 },
    tractFile: 'tn-tracts.geojson',
    facilityFile: 'tn-facilities.geojson',
    physicianFile: 'tn-physicians.geojson',
  },
};

export const ALL_STATE_KEYS: StateKey[] = Object.keys(STATE_REGISTRY) as StateKey[];

export const ALL_ANCHORS: AnchorPoint[] = ALL_STATE_KEYS.flatMap(
  (k) => STATE_REGISTRY[k].anchors,
);

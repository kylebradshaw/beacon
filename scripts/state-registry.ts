import { BEACON_CONFIG } from '../src/app/beacon.config';

export type FacilityAdapter = 'download' | 'scrape' | 'manual' | 'npiOnly';

export interface AnchorPoint {
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface StateEntry {
  key: string;
  fips: string;
  name: string;
  npiState: string;
  adapter: FacilityAdapter;
  /** True when ingest artifacts are published for this state. */
  hasArtifacts: boolean;
  anchors: AnchorPoint[];
  bounds: { north: number; south: number; east: number; west: number };
  tractFile: string;
  facilityFile: string;
  physicianFile: string;
  dataQualityFile: string;
}

function entry(args: {
  key: string;
  fips: string;
  name: string;
  npi: string;
  bounds: { north: number; south: number; east: number; west: number };
  anchors: AnchorPoint[];
  adapter?: FacilityAdapter;
  hasArtifacts?: boolean;
}): StateEntry {
  const k = args.key;
  return {
    key: k,
    fips: args.fips,
    name: args.name,
    npiState: args.npi,
    adapter: args.adapter ?? 'npiOnly',
    hasArtifacts: args.hasArtifacts ?? false,
    bounds: args.bounds,
    anchors: args.anchors,
    tractFile: `${k}-tracts.geojson`,
    facilityFile: `${k}-facilities.geojson`,
    physicianFile: `${k}-physicians.geojson`,
    dataQualityFile: `${k}-data-quality.json`,
  };
}

const A = (label: string, lat: number, lng: number, zoom: number): AnchorPoint => ({ label, lat, lng, zoom });

export const STATE_REGISTRY = {
  al: entry({
    key: 'al', fips: '01', name: 'Alabama', npi: 'AL',
    bounds: { north: 35.01, south: 30.21, east: -84.89, west: -88.47 },
    anchors: [A('Montgomery', 32.3792, -86.3077, 7)],
  }),
  ak: entry({
    key: 'ak', fips: '02', name: 'Alaska', npi: 'AK',
    bounds: { north: 71.39, south: 51.21, east: -129.97, west: -179.15 },
    anchors: [A('Juneau', 58.3019, -134.4197, 5)],
  }),
  az: entry({
    key: 'az', fips: '04', name: 'Arizona', npi: 'AZ',
    bounds: { north: 37.00, south: 31.33, east: -109.05, west: -114.82 },
    anchors: [A('Phoenix', 33.4484, -112.0740, 7)],
  }),
  ar: entry({
    key: 'ar', fips: '05', name: 'Arkansas', npi: 'AR',
    bounds: { north: 36.50, south: 33.00, east: -89.64, west: -94.62 },
    anchors: [A('Little Rock', 34.7465, -92.2896, 7)],
  }),
  ca: entry({
    key: 'ca', fips: '06', name: 'California', npi: 'CA',
    bounds: { north: 42.01, south: 32.53, east: -114.13, west: -124.41 },
    anchors: [A('Sacramento', 38.5816, -121.4944, 6)],
  }),
  co: entry({
    key: 'co', fips: '08', name: 'Colorado', npi: 'CO',
    bounds: { north: 41.00, south: 36.99, east: -102.04, west: -109.06 },
    anchors: [A('Denver', 39.7392, -104.9903, 7)],
  }),
  ct: entry({
    key: 'ct', fips: '09', name: 'Connecticut', npi: 'CT',
    bounds: { north: 42.05, south: 40.99, east: -71.79, west: -73.73 },
    anchors: [A('Hartford', 41.7637, -72.6851, 8)],
  }),
  de: entry({
    key: 'de', fips: '10', name: 'Delaware', npi: 'DE',
    bounds: { north: 39.84, south: 38.45, east: -75.05, west: -75.79 },
    anchors: [A('Dover', 39.1582, -75.5244, 8)],
  }),
  dc: entry({
    key: 'dc', fips: '11', name: 'District of Columbia', npi: 'DC',
    bounds: { north: 38.99, south: 38.79, east: -76.91, west: -77.12 },
    anchors: [A('Washington', 38.9072, -77.0369, 10)],
  }),
  fl: entry({
    key: 'fl', fips: '12', name: 'Florida', npi: 'FL',
    bounds: { north: 31.00, south: 24.52, east: -80.03, west: -87.63 },
    adapter: 'npiOnly',
    hasArtifacts: false,
    anchors: [A('Tallahassee', 30.4383, -84.2807, 7)],
  }),
  ga: entry({
    key: 'ga', fips: '13', name: 'Georgia', npi: 'GA',
    bounds: { north: 35.00, south: 30.36, east: -80.84, west: -85.61 },
    anchors: [A('Atlanta', 33.7490, -84.3880, 7)],
  }),
  hi: entry({
    key: 'hi', fips: '15', name: 'Hawaii', npi: 'HI',
    bounds: { north: 22.24, south: 18.91, east: -154.81, west: -160.25 },
    anchors: [A('Honolulu', 21.3099, -157.8581, 7)],
  }),
  id: entry({
    key: 'id', fips: '16', name: 'Idaho', npi: 'ID',
    bounds: { north: 49.00, south: 41.99, east: -111.04, west: -117.24 },
    anchors: [A('Boise', 43.6150, -116.2023, 6)],
  }),
  il: entry({
    key: 'il', fips: '17', name: 'Illinois', npi: 'IL',
    bounds: { north: 42.51, south: 36.97, east: -87.50, west: -91.51 },
    adapter: 'manual',
    hasArtifacts: true,
    anchors: [A('Springfield', 39.7817, -89.6501, 7)],
  }),
  in: entry({
    key: 'in', fips: '18', name: 'Indiana', npi: 'IN',
    bounds: { north: 41.76, south: 37.77, east: -84.78, west: -88.10 },
    anchors: [A('Indianapolis', 39.7684, -86.1581, 7)],
  }),
  ia: entry({
    key: 'ia', fips: '19', name: 'Iowa', npi: 'IA',
    bounds: { north: 43.50, south: 40.38, east: -90.14, west: -96.64 },
    anchors: [A('Des Moines', 41.5868, -93.6250, 7)],
  }),
  ks: entry({
    key: 'ks', fips: '20', name: 'Kansas', npi: 'KS',
    bounds: { north: 40.00, south: 36.99, east: -94.60, west: -102.05 },
    anchors: [A('Topeka', 39.0473, -95.6752, 7)],
  }),
  ky: entry({
    key: 'ky', fips: '21', name: 'Kentucky', npi: 'KY',
    bounds: { north: 39.15, south: 36.50, east: -81.96, west: -89.57 },
    anchors: [A('Frankfort', 38.2009, -84.8733, 7)],
  }),
  la: entry({
    key: 'la', fips: '22', name: 'Louisiana', npi: 'LA',
    bounds: { north: 33.02, south: 28.93, east: -88.76, west: -94.04 },
    anchors: [A('Baton Rouge', 30.4515, -91.1871, 7)],
  }),
  me: entry({
    key: 'me', fips: '23', name: 'Maine', npi: 'ME',
    bounds: { north: 47.46, south: 43.06, east: -66.95, west: -71.08 },
    anchors: [A('Augusta', 44.3106, -69.7795, 7)],
  }),
  md: entry({
    key: 'md', fips: '24', name: 'Maryland', npi: 'MD',
    bounds: { north: 39.72, south: 37.92, east: -75.05, west: -79.49 },
    anchors: [A('Annapolis', 38.9784, -76.4922, 7)],
  }),
  ma: entry({
    key: 'ma', fips: '25', name: 'Massachusetts', npi: 'MA',
    bounds: { north: 42.89, south: 41.18, east: -69.86, west: -73.51 },
    adapter: 'download',
    hasArtifacts: true,
    anchors: [A('Golden Way', 42.3765, -71.2356, 11)],
  }),
  mi: entry({
    key: 'mi', fips: '26', name: 'Michigan', npi: 'MI',
    bounds: { north: 48.31, south: 41.70, east: -82.41, west: -90.42 },
    anchors: [A('Lansing', 42.7325, -84.5555, 6)],
  }),
  mn: entry({
    key: 'mn', fips: '27', name: 'Minnesota', npi: 'MN',
    bounds: { north: 49.38, south: 43.50, east: -89.49, west: -97.24 },
    anchors: [A('Saint Paul', 44.9537, -93.0900, 6)],
  }),
  ms: entry({
    key: 'ms', fips: '28', name: 'Mississippi', npi: 'MS',
    bounds: { north: 34.99, south: 30.17, east: -88.10, west: -91.66 },
    anchors: [A('Jackson', 32.2988, -90.1848, 7)],
  }),
  mo: entry({
    key: 'mo', fips: '29', name: 'Missouri', npi: 'MO',
    bounds: { north: 40.61, south: 35.99, east: -89.10, west: -95.77 },
    anchors: [A('Jefferson City', 38.5767, -92.1735, 7)],
  }),
  mt: entry({
    key: 'mt', fips: '30', name: 'Montana', npi: 'MT',
    bounds: { north: 49.00, south: 44.36, east: -104.04, west: -116.05 },
    anchors: [A('Helena', 46.5891, -112.0391, 6)],
  }),
  ne: entry({
    key: 'ne', fips: '31', name: 'Nebraska', npi: 'NE',
    bounds: { north: 43.00, south: 39.99, east: -95.31, west: -104.05 },
    anchors: [A('Lincoln', 40.8136, -96.7026, 7)],
  }),
  nv: entry({
    key: 'nv', fips: '32', name: 'Nevada', npi: 'NV',
    bounds: { north: 42.00, south: 35.00, east: -114.04, west: -120.01 },
    anchors: [A('Carson City', 39.1638, -119.7674, 6)],
  }),
  nh: entry({
    key: 'nh', fips: '33', name: 'New Hampshire', npi: 'NH',
    bounds: { north: 45.30, south: 42.69, east: -70.61, west: -72.56 },
    anchors: [A('Concord', 43.2081, -71.5376, 8)],
  }),
  nj: entry({
    key: 'nj', fips: '34', name: 'New Jersey', npi: 'NJ',
    bounds: { north: 41.36, south: 38.93, east: -73.89, west: -75.56 },
    anchors: [A('Trenton', 40.2206, -74.7597, 8)],
  }),
  nm: entry({
    key: 'nm', fips: '35', name: 'New Mexico', npi: 'NM',
    bounds: { north: 37.00, south: 31.33, east: -103.00, west: -109.05 },
    anchors: [A('Santa Fe', 35.6870, -105.9378, 7)],
  }),
  ny: entry({
    key: 'ny', fips: '36', name: 'New York', npi: 'NY',
    bounds: { north: 45.02, south: 40.50, east: -71.86, west: -79.76 },
    anchors: [A('Albany', 42.6526, -73.7562, 7)],
  }),
  nc: entry({
    key: 'nc', fips: '37', name: 'North Carolina', npi: 'NC',
    bounds: { north: 36.59, south: 33.84, east: -75.46, west: -84.32 },
    anchors: [A('Raleigh', 35.7796, -78.6382, 7)],
  }),
  nd: entry({
    key: 'nd', fips: '38', name: 'North Dakota', npi: 'ND',
    bounds: { north: 49.00, south: 45.94, east: -96.55, west: -104.05 },
    anchors: [A('Bismarck', 46.8083, -100.7837, 7)],
  }),
  oh: entry({
    key: 'oh', fips: '39', name: 'Ohio', npi: 'OH',
    bounds: { north: 42.32, south: 38.40, east: -80.52, west: -84.82 },
    adapter: 'npiOnly',
    hasArtifacts: true,
    anchors: [A('Columbus', 39.9612, -82.9988, 7)],
  }),
  ok: entry({
    key: 'ok', fips: '40', name: 'Oklahoma', npi: 'OK',
    bounds: { north: 37.00, south: 33.62, east: -94.43, west: -103.00 },
    anchors: [A('Oklahoma City', 35.4676, -97.5164, 7)],
  }),
  or: entry({
    key: 'or', fips: '41', name: 'Oregon', npi: 'OR',
    bounds: { north: 46.27, south: 41.99, east: -116.46, west: -124.57 },
    anchors: [A('Salem', 44.9429, -123.0351, 6)],
  }),
  pa: entry({
    key: 'pa', fips: '42', name: 'Pennsylvania', npi: 'PA',
    bounds: { north: 42.27, south: 39.72, east: -74.69, west: -80.52 },
    anchors: [A('Harrisburg', 40.2732, -76.8867, 7)],
  }),
  ri: entry({
    key: 'ri', fips: '44', name: 'Rhode Island', npi: 'RI',
    bounds: { north: 42.02, south: 41.15, east: -71.12, west: -71.86 },
    anchors: [A('Providence', 41.8240, -71.4128, 9)],
  }),
  sc: entry({
    key: 'sc', fips: '45', name: 'South Carolina', npi: 'SC',
    bounds: { north: 35.21, south: 32.03, east: -78.55, west: -83.35 },
    anchors: [A('Columbia', 34.0007, -81.0348, 7)],
  }),
  sd: entry({
    key: 'sd', fips: '46', name: 'South Dakota', npi: 'SD',
    bounds: { north: 45.94, south: 42.48, east: -96.44, west: -104.06 },
    anchors: [A('Pierre', 44.3683, -100.3510, 7)],
  }),
  tn: entry({
    key: 'tn', fips: '47', name: 'Tennessee', npi: 'TN',
    bounds: { north: 36.68, south: 34.98, east: -81.65, west: -90.31 },
    adapter: 'npiOnly',
    hasArtifacts: true,
    anchors: [
      A('Monteagle', 35.2401, -85.8394, 10),
      A('Tracy City', 35.2612, -85.7361, 11),
    ],
  }),
  tx: entry({
    key: 'tx', fips: '48', name: 'Texas', npi: 'TX',
    bounds: { north: 36.50, south: 25.84, east: -93.51, west: -106.65 },
    anchors: [A('Austin', 30.2672, -97.7431, 6)],
  }),
  ut: entry({
    key: 'ut', fips: '49', name: 'Utah', npi: 'UT',
    bounds: { north: 42.00, south: 36.99, east: -109.04, west: -114.05 },
    anchors: [A('Salt Lake City', 40.7608, -111.8910, 7)],
  }),
  vt: entry({
    key: 'vt', fips: '50', name: 'Vermont', npi: 'VT',
    bounds: { north: 45.02, south: 42.73, east: -71.50, west: -73.43 },
    anchors: [A('Montpelier', 44.2601, -72.5754, 8)],
  }),
  va: entry({
    key: 'va', fips: '51', name: 'Virginia', npi: 'VA',
    bounds: { north: 39.47, south: 36.54, east: -75.24, west: -83.68 },
    anchors: [A('Richmond', 37.5407, -77.4360, 7)],
  }),
  wa: entry({
    key: 'wa', fips: '53', name: 'Washington', npi: 'WA',
    bounds: { north: 49.00, south: 45.54, east: -116.92, west: -124.85 },
    anchors: [A('Olympia', 47.0379, -122.9007, 7)],
  }),
  wv: entry({
    key: 'wv', fips: '54', name: 'West Virginia', npi: 'WV',
    bounds: { north: 40.64, south: 37.20, east: -77.72, west: -82.64 },
    anchors: [A('Charleston', 38.3498, -81.6326, 7)],
  }),
  wi: entry({
    key: 'wi', fips: '55', name: 'Wisconsin', npi: 'WI',
    bounds: { north: 47.08, south: 42.49, east: -86.81, west: -92.89 },
    anchors: [A('Madison', 43.0731, -89.4012, 7)],
  }),
  wy: entry({
    key: 'wy', fips: '56', name: 'Wyoming', npi: 'WY',
    bounds: { north: 45.01, south: 40.99, east: -104.05, west: -111.05 },
    anchors: [A('Cheyenne', 41.1399, -104.8202, 7)],
  }),
} satisfies Record<string, StateEntry>;

export type StateKey = keyof typeof STATE_REGISTRY;

export const ALL_STATE_KEYS: StateKey[] = Object.keys(STATE_REGISTRY) as StateKey[];

/** Keys with published artifacts that are not listed in `disabled`. */
export function loadedStateKeys(
  registry: Record<StateKey, StateEntry>,
  disabled: readonly string[],
): StateKey[] {
  return (Object.keys(registry) as StateKey[]).filter(
    (k) => registry[k].hasArtifacts && !disabled.includes(k),
  );
}

/**
 * States with published ingest artifacts that `BEACON_CONFIG.states.disabled`
 * does not switch off. The default ingest set, the default tile and manifest
 * sets, the default frontend layer-fetch set, and the default map-fit-bounds
 * set derive from this list. Adding a new state to the registry does not
 * move it onto this list — flip `hasArtifacts: true` when the adapter
 * has been wired and the artifacts are published.
 */
export const LOADED_STATE_KEYS: StateKey[] = loadedStateKeys(
  STATE_REGISTRY,
  BEACON_CONFIG.states.disabled,
);

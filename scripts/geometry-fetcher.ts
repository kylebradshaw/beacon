import type { TractGeometry } from './types';

const TIGERWEB_BASE =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2022/MapServer/6/query';

const PAGE_SIZE = 500;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;
const USER_AGENT = 'Mozilla/5.0 (compatible; beacon-ingest/1.0)';

interface TigerFeature {
  type: 'Feature';
  properties: {
    GEOID: string;
    BASENAME: string;
    AREALAND: number;
    [key: string]: unknown;
  };
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

interface TigerResponse {
  type: 'FeatureCollection';
  features: TigerFeature[];
  properties?: {
    exceededTransferLimit?: boolean;
  };
}

function buildQueryUrl(stateFips: string, offset: number): string {
  const params = new URLSearchParams({
    where: `STATE='${stateFips}'`,
    outFields: 'GEOID,BASENAME,AREALAND',
    f: 'geojson',
    outSR: '4326',
    returnGeometry: 'true',
    resultOffset: String(offset),
    resultRecordCount: String(PAGE_SIZE),
  });
  return `${TIGERWEB_BASE}?${params}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  fetchFn: typeof fetch,
  retries: number = MAX_RETRIES,
): Promise<TigerResponse> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const response = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!response.ok) {
      if (attempt < retries) {
        const delay = RETRY_DELAY_MS * attempt;
        console.warn(`  TIGERweb returned ${response.status}, retrying in ${delay}ms (attempt ${attempt}/${retries})...`);
        await sleep(delay);
        continue;
      }
      throw new Error(`TIGERweb API error: ${response.status} ${response.statusText}`);
    }

    const text = await response.text();
    let data: TigerResponse;
    try {
      data = JSON.parse(text);
    } catch {
      if (attempt < retries) {
        const delay = RETRY_DELAY_MS * attempt;
        console.warn(`  TIGERweb returned non-JSON response, retrying in ${delay}ms (attempt ${attempt}/${retries})...`);
        await sleep(delay);
        continue;
      }
      throw new Error(
        `TIGERweb returned non-JSON response (${text.substring(0, 100)}...)`,
      );
    }

    if (!data.features) {
      if (attempt < retries) {
        const delay = RETRY_DELAY_MS * attempt;
        console.warn(`  TIGERweb response missing features, retrying in ${delay}ms (attempt ${attempt}/${retries})...`);
        await sleep(delay);
        continue;
      }
      throw new Error(
        `TIGERweb response missing features: ${JSON.stringify(data).substring(0, 200)}`,
      );
    }

    return data;
  }
  throw new Error('TIGERweb fetch exhausted all retries');
}

export async function fetchTractGeometries(
  stateFips: string,
  fetchFn: typeof fetch = fetch,
): Promise<TractGeometry[]> {
  const allTracts: TractGeometry[] = [];
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    const url = buildQueryUrl(stateFips, offset);

    // Add a small delay between pages to avoid overwhelming the server
    if (offset > 0) {
      await sleep(500);
    }

    const data = await fetchWithRetry(url, fetchFn);

    for (const feature of data.features) {
      allTracts.push({
        geoid: feature.properties.GEOID,
        name: feature.properties.BASENAME,
        areaLand: feature.properties.AREALAND,
        geometry: feature.geometry,
      });
    }

    hasMore =
      data.features.length === PAGE_SIZE ||
      data.properties?.exceededTransferLimit === true;
    offset += data.features.length;

    if (data.features.length === 0) break;
  }

  console.log(`  Fetched ${allTracts.length} tract geometries`);
  return allTracts;
}

export { buildQueryUrl };

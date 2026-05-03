import type { TractGeometry } from './types';

const TIGERWEB_BASE =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2022/MapServer/6/query';

const PAGE_SIZE = 1000;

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

export async function fetchTractGeometries(
  stateFips: string,
  fetchFn: typeof fetch = fetch,
): Promise<TractGeometry[]> {
  const allTracts: TractGeometry[] = [];
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    const url = buildQueryUrl(stateFips, offset);
    const response = await fetchFn(url);
    if (!response.ok) {
      throw new Error(`TIGERweb API error: ${response.status} ${response.statusText}`);
    }

    const data: TigerResponse = await response.json();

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

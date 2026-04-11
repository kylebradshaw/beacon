import type { FeatureCollection, Feature, Polygon, MultiPolygon } from 'geojson';
import type { CensusTractData, TractGeometry, TractFeatureProperties } from './types';

const SQ_METERS_PER_SQ_MILE = 2_589_988.11;

export function buildTractGeoJson(
  censusData: CensusTractData[],
  geometries: TractGeometry[],
): FeatureCollection<Polygon | MultiPolygon, TractFeatureProperties> {
  const geoMap = new Map<string, TractGeometry>();
  for (const geo of geometries) {
    geoMap.set(geo.geoid, geo);
  }

  const features: Feature<Polygon | MultiPolygon, TractFeatureProperties>[] = [];
  let matched = 0;
  let unmatched = 0;

  for (const tract of censusData) {
    const geo = geoMap.get(tract.geoid);
    if (!geo) {
      unmatched++;
      continue;
    }
    matched++;

    const areaLandSqMi = geo.areaLand / SQ_METERS_PER_SQ_MILE;
    const pop65plusDensity = areaLandSqMi > 0 ? tract.age.pop65plus / areaLandSqMi : 0;

    features.push({
      type: 'Feature',
      properties: {
        ...tract,
        areaLandSqMi: Math.round(areaLandSqMi * 100) / 100,
        pop65plusDensity: Math.round(pop65plusDensity),
      },
      geometry: geo.geometry,
    });
  }

  console.log(`  Joined ${matched} tracts, ${unmatched} census records had no geometry match`);

  return {
    type: 'FeatureCollection',
    features,
  };
}

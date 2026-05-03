import type { FeatureCollection, Feature, Point, Polygon, MultiPolygon } from 'geojson';
import distance from '@turf/distance';
import centroid from '@turf/centroid';
import { point } from '@turf/helpers';
import type { FacilityData, FlatTractProperties, FlatFacilityProperties } from './types';

const RADII: [5, 10, 15] = [5, 10, 15];

function tractCentroid(geometry: Polygon | MultiPolygon): [number, number] {
  const c = centroid({ type: 'Feature', properties: {}, geometry });
  return c.geometry.coordinates as [number, number];
}

export function computePopWithinRadius(
  facilityCoords: [number, number],
  tracts: FeatureCollection<Polygon | MultiPolygon, FlatTractProperties>,
  radiusMiles: number,
): number {
  let totalPop = 0;

  for (const tract of tracts.features) {
    const center = tractCentroid(tract.geometry);
    const dist = distance(point(facilityCoords), point(center), { units: 'miles' });
    if (dist <= radiusMiles) {
      totalPop += tract.properties.age_pop65plus;
    }
  }

  return totalPop;
}

export function buildFacilityGeoJson(
  facilities: FacilityData[],
  tracts: FeatureCollection<Polygon | MultiPolygon, FlatTractProperties>,
): FeatureCollection<Point, FlatFacilityProperties> {
  const features: Feature<Point, FlatFacilityProperties>[] = [];

  for (const facility of facilities) {
    const coords: [number, number] = [facility.lng, facility.lat];

    const [pop5, pop10, pop15] = RADII.map((r) =>
      computePopWithinRadius(coords, tracts, r),
    );

    features.push({
      type: 'Feature',
      properties: {
        name: facility.name,
        address: facility.address,
        city: facility.city,
        zip: facility.zip,
        capacity: facility.capacity,
        source: facility.source,
        serviceType: facility.serviceType,
        npi: facility.npi,
        phone: facility.phone,
        pop65plus_5mi: pop5,
        pop65plus_10mi: pop10,
        pop65plus_15mi: pop15,
      },
      geometry: {
        type: 'Point',
        coordinates: coords,
      },
    });
  }

  console.log(`  Built ${features.length} facility features with spatial stats`);

  return {
    type: 'FeatureCollection',
    features,
  };
}

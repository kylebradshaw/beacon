import { describe, it, expect } from 'vitest';
import { buildFacilityGeoJson, computePopWithinRadius } from '../facility-builder';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import type { FacilityData, FlatTractProperties } from '../types';

function makeTractFeature(
  geoid: string,
  centerLng: number,
  centerLat: number,
  pop65plus: number,
): GeoJSON.Feature<Polygon, FlatTractProperties> {
  const offset = 0.005;
  return {
    type: 'Feature',
    properties: {
      geoid,
      name: `Tract ${geoid}`,
      totalPop: pop65plus * 5,
      age_pop55plus: pop65plus + 200,
      age_pop60plus: pop65plus + 100,
      age_pop65plus: pop65plus,
      age_pop70plus: Math.floor(pop65plus * 0.7),
      age_pop75plus: Math.floor(pop65plus * 0.4),
      age_pop80plus: Math.floor(pop65plus * 0.2),
      age_pop85plus: Math.floor(pop65plus * 0.05),
      income_median: 60000,
      poverty_total: 0,
      poverty_totalInPoverty: 0,
      poverty_pop65plusInPoverty: 0,
      housing_medianGrossRent: 0,
      housing_medianHomeValue: 0,
      race_total: 0,
      race_whiteNonHispanic: 0,
      race_blackNonHispanic: 0,
      race_asianNonHispanic: 0,
      race_hispanicLatino: 0,
      language_total: 0,
      language_englishOnly: 0,
      language_spanish: 0,
      language_frenchHaitianCajun: 0,
      language_russianPolishSlavic: 0,
      language_otherIndoEuropean: 0,
      language_chinese: 0,
      language_vietnamese: 0,
      language_tagalog: 0,
      language_otherAsianPacific: 0,
      language_arabic: 0,
      areaLandSqMi: 1.0,
      pop65plusDensity: pop65plus,
      homecareEligible: null,
      homecareReceiving: null,
      homecareGap: null,
      homecareConfidenceLow: null,
      homecareConfidenceHigh: null,
      homecareMissingFields: '',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [centerLng - offset, centerLat - offset],
        [centerLng + offset, centerLat - offset],
        [centerLng + offset, centerLat + offset],
        [centerLng - offset, centerLat + offset],
        [centerLng - offset, centerLat - offset],
      ]],
    },
  };
}

const TRACTS: FeatureCollection<Polygon | MultiPolygon, FlatTractProperties> = {
  type: 'FeatureCollection',
  features: [
    makeTractFeature('t1', -71.06, 42.36, 500),
    makeTractFeature('t2', -71.10, 42.36, 300),
    makeTractFeature('t3', -71.30, 42.36, 200),
    makeTractFeature('t4', -72.00, 42.36, 400),
  ],
};

const FACILITY: FacilityData = {
  name: 'Test Facility',
  address: '123 Main',
  city: 'Boston',
  state: 'MA',
  zip: '02101',
  capacity: 40,
  lat: 42.36,
  lng: -71.06,
  source: 'dph',
  serviceType: 'adult-daycare',
};

describe('computePopWithinRadius', () => {
  it('counts only tracts within the given radius', () => {
    const pop5 = computePopWithinRadius([-71.06, 42.36], TRACTS, 5);
    expect(pop5).toBeGreaterThanOrEqual(500);
    expect(pop5).toBeLessThan(1500);
  });

  it('counts more tracts at larger radius', () => {
    const pop5 = computePopWithinRadius([-71.06, 42.36], TRACTS, 5);
    const pop15 = computePopWithinRadius([-71.06, 42.36], TRACTS, 15);
    expect(pop15).toBeGreaterThan(pop5);
  });

  it('returns 0 for empty tracts', () => {
    const empty: FeatureCollection<Polygon | MultiPolygon, FlatTractProperties> = {
      type: 'FeatureCollection',
      features: [],
    };
    expect(computePopWithinRadius([-71.06, 42.36], empty, 10)).toBe(0);
  });
});

describe('buildFacilityGeoJson', () => {
  it('creates a feature for each facility', () => {
    const result = buildFacilityGeoJson([FACILITY], TRACTS);

    expect(result.type).toBe('FeatureCollection');
    expect(result.features).toHaveLength(1);

    const feature = result.features[0];
    expect(feature.geometry.type).toBe('Point');
    expect(feature.geometry.coordinates).toEqual([-71.06, 42.36]);
    expect(feature.properties.name).toBe('Test Facility');
    expect(feature.properties.capacity).toBe(40);
  });

  it('computes pop65plus for all three radii', () => {
    const result = buildFacilityGeoJson([FACILITY], TRACTS);
    const props = result.features[0].properties;

    expect(props.pop65plus_5mi).toBeGreaterThanOrEqual(0);
    expect(props.pop65plus_10mi).toBeGreaterThanOrEqual(props.pop65plus_5mi);
    expect(props.pop65plus_15mi).toBeGreaterThanOrEqual(props.pop65plus_10mi);
  });

  it('handles empty facilities array', () => {
    const result = buildFacilityGeoJson([], TRACTS);
    expect(result.features).toHaveLength(0);
  });

  it('handles multiple facilities', () => {
    const facilities: FacilityData[] = [
      FACILITY,
      { ...FACILITY, name: 'Second Facility', lat: 42.30, lng: -71.10 },
    ];
    const result = buildFacilityGeoJson(facilities, TRACTS);
    expect(result.features).toHaveLength(2);
    expect(result.features[0].properties.name).toBe('Test Facility');
    expect(result.features[1].properties.name).toBe('Second Facility');
  });
});

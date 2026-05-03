import { describe, it, expect } from 'vitest';
import { buildTractGeoJson } from '../geojson-builder';
import type { CensusTractData, TractGeometry } from '../types';

function makeTract(geoid: string, pop65plus: number): CensusTractData {
  return {
    geoid,
    name: `Tract ${geoid}`,
    totalPop: pop65plus * 5,
    age: {
      pop55plus: pop65plus + 200,
      pop60plus: pop65plus + 100,
      pop65plus,
      pop70plus: Math.floor(pop65plus * 0.7),
      pop75plus: Math.floor(pop65plus * 0.4),
      pop80plus: Math.floor(pop65plus * 0.2),
      pop85plus: Math.floor(pop65plus * 0.05),
      pop65plusWithDisability: Math.floor(pop65plus * 0.46),
    },
    income: { median: 60000 },
    poverty: { total: pop65plus * 5, totalInPoverty: 50, pop65plusInPoverty: 20 },
    housing: { medianGrossRent: 1500, medianHomeValue: 450000 },
    race: {
      total: pop65plus * 5,
      whiteNonHispanic: pop65plus * 3,
      blackNonHispanic: pop65plus,
      asianNonHispanic: Math.floor(pop65plus * 0.5),
      hispanicLatino: Math.floor(pop65plus * 0.5),
    },
    language: {
      total: pop65plus * 4,
      englishOnly: pop65plus * 3,
      spanish: Math.floor(pop65plus * 0.3),
      frenchHaitianCajun: 10,
      russianPolishSlavic: 5,
      otherIndoEuropean: 20,
      chinese: 15,
      vietnamese: 8,
      tagalog: 5,
      otherAsianPacific: 3,
      arabic: 2,
    },
  };
}

function makeGeometry(geoid: string, areaLand: number): TractGeometry {
  return {
    geoid,
    name: `Tract ${geoid}`,
    areaLand,
    geometry: {
      type: 'Polygon',
      coordinates: [[[-71.0, 42.0], [-70.99, 42.0], [-70.99, 42.01], [-71.0, 42.01], [-71.0, 42.0]]],
    },
  };
}

describe('buildTractGeoJson', () => {
  it('joins census data to geometries by GEOID', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);

    expect(result.type).toBe('FeatureCollection');
    expect(result.features).toHaveLength(1);

    const feature = result.features[0];
    expect(feature.properties.geoid).toBe('25001010100');
    expect(feature.properties.age_pop65plus).toBe(500);
    expect(feature.properties.totalPop).toBe(2500);
    expect(feature.geometry.type).toBe('Polygon');
  });

  it('computes area in square miles', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);
    expect(result.features[0].properties.areaLandSqMi).toBeCloseTo(1.0, 1);
  });

  it('computes pop65plus density per square mile', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);
    expect(result.features[0].properties.pop65plusDensity).toBe(500);
  });

  it('skips census tracts without matching geometry', () => {
    const census = [
      makeTract('25001010100', 500),
      makeTract('25001999999', 300),
    ];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);
    expect(result.features).toHaveLength(1);
    expect(result.features[0].properties.geoid).toBe('25001010100');
  });

  it('handles empty input', () => {
    const result = buildTractGeoJson([], []);
    expect(result.type).toBe('FeatureCollection');
    expect(result.features).toHaveLength(0);
  });

  it('preserves all flattened demographic properties', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);
    const props = result.features[0].properties;

    expect(props.income_median).toBe(60000);
    expect(props.race_whiteNonHispanic).toBe(1500);
    expect(props.language_spanish).toBe(150);
    expect(props.age_pop85plus).toBe(25);
    expect(props.language_total).toBe(2000);
    expect(props.race_total).toBe(2500);
  });

  it('handles zero area without division errors', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 0)];

    const result = buildTractGeoJson(census, geos);
    expect(result.features[0].properties.pop65plusDensity).toBe(0);
    expect(result.features[0].properties.areaLandSqMi).toBe(0);
  });

  it('writes homecare fields from utilization estimates', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];
    const estimates = new Map([
      ['25001010100', {
        eligible: 230,
        receiving: 47,
        gap: 183,
        confidenceLow: 137,
        confidenceHigh: 229,
        missingFields: [],
      }],
    ]);

    const result = buildTractGeoJson(census, geos, estimates);
    const props = result.features[0].properties;

    expect(props.homecareEligible).toBe(230);
    expect(props.homecareReceiving).toBe(47);
    expect(props.homecareGap).toBe(183);
    expect(props.homecareConfidenceLow).toBe(137);
    expect(props.homecareConfidenceHigh).toBe(229);
    expect(props.homecareMissingFields).toBe('');
  });

  it('writes null homecare fields when no estimates provided', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];

    const result = buildTractGeoJson(census, geos);
    const props = result.features[0].properties;

    expect(props.homecareEligible).toBeNull();
    expect(props.homecareReceiving).toBeNull();
    expect(props.homecareGap).toBeNull();
    expect(props.homecareMissingFields).toBe('');
  });

  it('joins missing fields as comma-separated string', () => {
    const census = [makeTract('25001010100', 500)];
    const geos = [makeGeometry('25001010100', 2_589_988)];
    const estimates = new Map([
      ['25001010100', {
        eligible: 230,
        receiving: null,
        gap: null,
        confidenceLow: null,
        confidenceHigh: null,
        missingFields: ['B18101 fallback', 'County HH rate missing'],
      }],
    ]);

    const result = buildTractGeoJson(census, geos, estimates);
    const props = result.features[0].properties;

    expect(props.homecareMissingFields).toBe('B18101 fallback, County HH rate missing');
  });
});

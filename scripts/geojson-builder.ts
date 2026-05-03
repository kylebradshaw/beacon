import type { FeatureCollection, Feature, Polygon, MultiPolygon } from 'geojson';
import simplify from '@turf/simplify';
import type { CensusTractData, TractGeometry, FlatTractProperties } from './types';
import type { UtilizationEstimate } from './utilization-estimator';

const SIMPLIFY_TOLERANCE = 0.0005;

const SQ_METERS_PER_SQ_MILE = 2_589_988.11;

function flattenTract(tract: CensusTractData): Omit<FlatTractProperties, 'areaLandSqMi' | 'pop65plusDensity' | 'homecareEligible' | 'homecareReceiving' | 'homecareGap' | 'homecareConfidenceLow' | 'homecareConfidenceHigh' | 'homecareMissingFields'> {
  return {
    geoid: tract.geoid,
    name: tract.name,
    totalPop: tract.totalPop,
    age_pop55plus: tract.age.pop55plus,
    age_pop60plus: tract.age.pop60plus,
    age_pop65plus: tract.age.pop65plus,
    age_pop70plus: tract.age.pop70plus,
    age_pop75plus: tract.age.pop75plus,
    age_pop80plus: tract.age.pop80plus,
    age_pop85plus: tract.age.pop85plus,
    income_median: tract.income.median,
    poverty_total: tract.poverty.total,
    poverty_totalInPoverty: tract.poverty.totalInPoverty,
    poverty_pop65plusInPoverty: tract.poverty.pop65plusInPoverty,
    housing_medianGrossRent: tract.housing.medianGrossRent,
    housing_medianHomeValue: tract.housing.medianHomeValue,
    race_total: tract.race.total,
    race_whiteNonHispanic: tract.race.whiteNonHispanic,
    race_blackNonHispanic: tract.race.blackNonHispanic,
    race_asianNonHispanic: tract.race.asianNonHispanic,
    race_hispanicLatino: tract.race.hispanicLatino,
    language_total: tract.language.total,
    language_englishOnly: tract.language.englishOnly,
    language_spanish: tract.language.spanish,
    language_frenchHaitianCajun: tract.language.frenchHaitianCajun,
    language_russianPolishSlavic: tract.language.russianPolishSlavic,
    language_otherIndoEuropean: tract.language.otherIndoEuropean,
    language_chinese: tract.language.chinese,
    language_vietnamese: tract.language.vietnamese,
    language_tagalog: tract.language.tagalog,
    language_otherAsianPacific: tract.language.otherAsianPacific,
    language_arabic: tract.language.arabic,
  };
}

export function buildTractGeoJson(
  censusData: CensusTractData[],
  geometries: TractGeometry[],
  estimates?: Map<string, UtilizationEstimate>,
): FeatureCollection<Polygon | MultiPolygon, FlatTractProperties> {
  const geoMap = new Map<string, TractGeometry>();
  for (const geo of geometries) {
    geoMap.set(geo.geoid, geo);
  }

  const features: Feature<Polygon | MultiPolygon, FlatTractProperties>[] = [];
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

    const simplified = simplify(
      { type: 'Feature', properties: {}, geometry: geo.geometry },
      { tolerance: SIMPLIFY_TOLERANCE, highQuality: false, mutate: true },
    );

    const est = estimates?.get(tract.geoid);

    features.push({
      type: 'Feature',
      properties: {
        ...flattenTract(tract),
        areaLandSqMi: Math.round(areaLandSqMi * 100) / 100,
        pop65plusDensity: Math.round(pop65plusDensity),
        homecareEligible: est?.eligible ?? null,
        homecareReceiving: est?.receiving ?? null,
        homecareGap: est?.gap ?? null,
        homecareConfidenceLow: est?.confidenceLow ?? null,
        homecareConfidenceHigh: est?.confidenceHigh ?? null,
        homecareMissingFields: est?.missingFields.join(', ') ?? '',
      },
      geometry: simplified.geometry as Polygon | MultiPolygon,
    });
  }

  console.log(`  Joined ${matched} tracts, ${unmatched} census records had no geometry match`);

  return {
    type: 'FeatureCollection',
    features,
  };
}

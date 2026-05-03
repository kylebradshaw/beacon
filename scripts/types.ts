export interface CensusTractData {
  geoid: string;
  name: string;
  totalPop: number;
  age: {
    pop55plus: number;
    pop60plus: number;
    pop65plus: number;
    pop70plus: number;
    pop75plus: number;
    pop80plus: number;
    pop85plus: number;
    pop65plusWithDisability: number | null;
  };
  income: {
    median: number;
  };
  poverty: {
    total: number;
    totalInPoverty: number;
    pop65plusInPoverty: number;
  };
  housing: {
    medianGrossRent: number;
    medianHomeValue: number;
  };
  race: {
    total: number;
    whiteNonHispanic: number;
    blackNonHispanic: number;
    asianNonHispanic: number;
    hispanicLatino: number;
  };
  language: {
    total: number;
    englishOnly: number;
    spanish: number;
    frenchHaitianCajun: number;
    russianPolishSlavic: number;
    otherIndoEuropean: number;
    chinese: number;
    vietnamese: number;
    tagalog: number;
    otherAsianPacific: number;
    arabic: number;
  };
}

export interface TractGeometry {
  geoid: string;
  name: string;
  areaLand: number;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface FlatTractProperties {
  geoid: string;
  name: string;
  totalPop: number;
  age_pop55plus: number;
  age_pop60plus: number;
  age_pop65plus: number;
  age_pop70plus: number;
  age_pop75plus: number;
  age_pop80plus: number;
  age_pop85plus: number;
  income_median: number;
  poverty_total: number;
  poverty_totalInPoverty: number;
  poverty_pop65plusInPoverty: number;
  housing_medianGrossRent: number;
  housing_medianHomeValue: number;
  race_total: number;
  race_whiteNonHispanic: number;
  race_blackNonHispanic: number;
  race_asianNonHispanic: number;
  race_hispanicLatino: number;
  language_total: number;
  language_englishOnly: number;
  language_spanish: number;
  language_frenchHaitianCajun: number;
  language_russianPolishSlavic: number;
  language_otherIndoEuropean: number;
  language_chinese: number;
  language_vietnamese: number;
  language_tagalog: number;
  language_otherAsianPacific: number;
  language_arabic: number;
  areaLandSqMi: number;
  pop65plusDensity: number;
  homecareEligible: number | null;
  homecareReceiving: number | null;
  homecareGap: number | null;
  homecareConfidenceLow: number | null;
  homecareConfidenceHigh: number | null;
  homecareMissingFields: string;
}

export type ServiceType = 'adult-daycare' | 'home-health';

export interface FacilityData {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  capacity: number;
  lat: number;
  lng: number;
  source: 'dph' | 'npi' | 'cms';
  serviceType: ServiceType;
  npi?: string;
  phone?: string;
}

export interface FlatFacilityProperties {
  name: string;
  address: string;
  city: string;
  zip: string;
  capacity: number;
  source: 'dph' | 'npi' | 'cms';
  serviceType: ServiceType;
  npi?: string;
  phone?: string;
  pop65plus_5mi: number;
  pop65plus_10mi: number;
  pop65plus_15mi: number;
}

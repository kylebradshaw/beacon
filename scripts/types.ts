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
  };
  income: {
    median: number;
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

export interface TractFeatureProperties extends CensusTractData {
  areaLandSqMi: number;
  pop65plusDensity: number;
}

import type { CensusTractData } from './types';

const ACS_BASE = 'https://api.census.gov/data/2022/acs/acs5';

const AGE_VARS_MALE = {
  B01001_017E: '55_59',
  B01001_018E: '60_61',
  B01001_019E: '62_64',
  B01001_020E: '65_66',
  B01001_021E: '67_69',
  B01001_022E: '70_74',
  B01001_023E: '75_79',
  B01001_024E: '80_84',
  B01001_025E: '85_plus',
} as const;

const AGE_VARS_FEMALE = {
  B01001_041E: '55_59',
  B01001_042E: '60_61',
  B01001_043E: '62_64',
  B01001_044E: '65_66',
  B01001_045E: '67_69',
  B01001_046E: '70_74',
  B01001_047E: '75_79',
  B01001_048E: '80_84',
  B01001_049E: '85_plus',
} as const;

const RACE_VARS = {
  B03002_001E: 'raceTotal',
  B03002_003E: 'whiteNonHispanic',
  B03002_004E: 'blackNonHispanic',
  B03002_006E: 'asianNonHispanic',
  B03002_012E: 'hispanicLatino',
} as const;

const LANGUAGE_VARS = {
  C16001_001E: 'langTotal',
  C16001_002E: 'englishOnly',
  C16001_003E: 'spanish',
  C16001_006E: 'frenchHaitianCajun',
  C16001_012E: 'russianPolishSlavic',
  C16001_015E: 'otherIndoEuropean',
  C16001_021E: 'chinese',
  C16001_024E: 'vietnamese',
  C16001_027E: 'tagalog',
  C16001_030E: 'otherAsianPacific',
  C16001_033E: 'arabic',
} as const;

// Poverty (B17001): totals and elderly sub-buckets
const POVERTY_VARS = [
  'B17001_001E', // Total
  'B17001_002E', // Total in poverty
  'B17001_015E', // Male 65-74 in poverty
  'B17001_016E', // Male 75+ in poverty
  'B17001_029E', // Female 65-74 in poverty
  'B17001_030E', // Female 75+ in poverty
];

// Housing cost proxies
const HOUSING_VARS = [
  'B25064_001E', // Median gross rent
  'B25077_001E', // Median value (owner-occupied)
];

// Disability by age (B18101): 65+ with a disability
const DISABILITY_VARS = [
  'B18101_016E', // Male 65-74 with a disability
  'B18101_019E', // Male 75+ with a disability
  'B18101_035E', // Female 65-74 with a disability
  'B18101_038E', // Female 75+ with a disability
];

const ALL_VARS = [
  'NAME',
  'B01001_001E',
  ...Object.keys(AGE_VARS_MALE),
  ...Object.keys(AGE_VARS_FEMALE),
  'B19013_001E',
  ...POVERTY_VARS,
  ...HOUSING_VARS,
  ...Object.keys(RACE_VARS),
  ...Object.keys(LANGUAGE_VARS),
  ...DISABILITY_VARS,
];

function parseNum(val: string | null | undefined): number {
  if (val === null || val === undefined || val === '' || val === '-') return 0;
  const n = parseInt(val, 10);
  return isNaN(n) ? 0 : n;
}

function buildAgeBreakdown(row: Record<string, string>): CensusTractData['age'] {
  const male: Record<string, number> = {};
  const female: Record<string, number> = {};

  for (const [varCode, bracket] of Object.entries(AGE_VARS_MALE)) {
    male[bracket] = parseNum(row[varCode]);
  }
  for (const [varCode, bracket] of Object.entries(AGE_VARS_FEMALE)) {
    female[bracket] = parseNum(row[varCode]);
  }

  const sum = (brackets: string[]) =>
    brackets.reduce(
      (acc, b) => acc + (male[b] ?? 0) + (female[b] ?? 0),
      0,
    );

  const allBrackets = ['55_59', '60_61', '62_64', '65_66', '67_69', '70_74', '75_79', '80_84', '85_plus'];

  return {
    pop55plus: sum(allBrackets),
    pop60plus: sum(allBrackets.slice(1)),
    pop65plus: sum(allBrackets.slice(3)),
    pop70plus: sum(allBrackets.slice(5)),
    pop75plus: sum(allBrackets.slice(6)),
    pop80plus: sum(allBrackets.slice(7)),
    pop85plus: sum(allBrackets.slice(8)),
    pop65plusWithDisability: null, // set by parseDisability65plus after
  };
}

function parseDisability65plus(row: Record<string, string>): number | null {
  const vals = DISABILITY_VARS.map((v) => row[v]);
  // If all disability vars are missing/null, return null (data unavailable)
  if (vals.every((v) => v === null || v === undefined || v === '' || v === '-')) return null;
  return vals.reduce((sum, v) => sum + parseNum(v), 0);
}

function parseRow(row: Record<string, string>): CensusTractData {
  const geoid = `${row['state']}${row['county']}${row['tract']}`;
  const age = buildAgeBreakdown(row);
  age.pop65plusWithDisability = parseDisability65plus(row);

  return {
    geoid,
    name: row['NAME'] ?? '',
    totalPop: parseNum(row['B01001_001E']),
    age,
    income: {
      median: parseNum(row['B19013_001E']),
    },
    poverty: {
      total: parseNum(row['B17001_001E']),
      totalInPoverty: parseNum(row['B17001_002E']),
      pop65plusInPoverty:
        parseNum(row['B17001_015E']) +
        parseNum(row['B17001_016E']) +
        parseNum(row['B17001_029E']) +
        parseNum(row['B17001_030E']),
    },
    housing: {
      medianGrossRent: parseNum(row['B25064_001E']),
      medianHomeValue: parseNum(row['B25077_001E']),
    },
    race: {
      total: parseNum(row['B03002_001E']),
      whiteNonHispanic: parseNum(row['B03002_003E']),
      blackNonHispanic: parseNum(row['B03002_004E']),
      asianNonHispanic: parseNum(row['B03002_006E']),
      hispanicLatino: parseNum(row['B03002_012E']),
    },
    language: {
      total: parseNum(row['C16001_001E']),
      englishOnly: parseNum(row['C16001_002E']),
      spanish: parseNum(row['C16001_003E']),
      frenchHaitianCajun: parseNum(row['C16001_006E']),
      russianPolishSlavic: parseNum(row['C16001_012E']),
      otherIndoEuropean: parseNum(row['C16001_015E']),
      chinese: parseNum(row['C16001_021E']),
      vietnamese: parseNum(row['C16001_024E']),
      tagalog: parseNum(row['C16001_027E']),
      otherAsianPacific: parseNum(row['C16001_030E']),
      arabic: parseNum(row['C16001_033E']),
    },
  };
}

export async function fetchCensusData(
  apiKey: string,
  stateFips: string,
  fetchFn: typeof fetch = fetch,
): Promise<CensusTractData[]> {
  const varList = ALL_VARS.join(',');
  const url = `${ACS_BASE}?get=${varList}&for=tract:*&in=state:${stateFips}&key=${apiKey}`;

  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(`Census API error: ${response.status} ${response.statusText}`);
  }

  const raw: string[][] = await response.json();
  if (raw.length < 2) {
    throw new Error('Census API returned no data rows');
  }

  const headers = raw[0];
  const rows = raw.slice(1);

  return rows.map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((h, i) => {
      record[h] = row[i];
    });
    return parseRow(record);
  });
}

export { ALL_VARS, DISABILITY_VARS, parseNum, buildAgeBreakdown, parseRow, parseDisability65plus };

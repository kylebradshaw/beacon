import { describe, it, expect, vi } from 'vitest';
import { fetchCensusData, parseNum, parseRow } from '../census-fetcher';

const MOCK_HEADERS = [
  'NAME',
  'B01001_001E',
  'B01001_017E', 'B01001_018E', 'B01001_019E',
  'B01001_020E', 'B01001_021E', 'B01001_022E', 'B01001_023E', 'B01001_024E', 'B01001_025E',
  'B01001_041E', 'B01001_042E', 'B01001_043E',
  'B01001_044E', 'B01001_045E', 'B01001_046E', 'B01001_047E', 'B01001_048E', 'B01001_049E',
  'B19013_001E',
  'B17001_001E', 'B17001_002E', 'B17001_015E', 'B17001_016E', 'B17001_029E', 'B17001_030E',
  'B25064_001E', 'B25077_001E',
  'B03002_001E', 'B03002_003E', 'B03002_004E', 'B03002_006E', 'B03002_012E',
  'C16001_001E', 'C16001_002E', 'C16001_003E', 'C16001_006E', 'C16001_012E',
  'C16001_015E', 'C16001_021E', 'C16001_024E', 'C16001_027E', 'C16001_030E', 'C16001_033E',
  'B18101_016E', 'B18101_019E', 'B18101_035E', 'B18101_038E',
  'state', 'county', 'tract',
];

const MOCK_ROW = [
  'Census Tract 101, Barnstable County, Massachusetts',
  '5000',
  '200', '80', '90',
  '100', '120', '150', '130', '80', '50',
  '180', '70', '85',
  '95', '110', '140', '120', '75', '45',
  '78500',
  // Poverty: total, in poverty, male 65-74 pov, male 75+ pov, female 65-74 pov, female 75+ pov
  '5000', '450', '20', '15', '25', '18',
  // Housing: median rent, median home value
  '1500', '450000',
  '5000', '3500', '600', '400', '350',
  '4800', '3000', '500', '100', '50',
  '200', '300', '80', '40', '60', '30',
  // B18101 disability: male 65-74, male 75+, female 65-74, female 75+
  '120', '95', '130', '85',
  '25', '001', '010100',
];

function makeMockFetch(headers: string[], rows: string[][]) {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve([headers, ...rows]),
  });
}

describe('parseNum', () => {
  it('parses valid integers', () => {
    expect(parseNum('42')).toBe(42);
    expect(parseNum('0')).toBe(0);
  });

  it('returns 0 for invalid values', () => {
    expect(parseNum(null)).toBe(0);
    expect(parseNum(undefined)).toBe(0);
    expect(parseNum('-')).toBe(0);
    expect(parseNum('')).toBe(0);
  });
});

describe('parseRow', () => {
  it('constructs correct GEOID from state+county+tract', () => {
    const record: Record<string, string> = {};
    MOCK_HEADERS.forEach((h, i) => {
      record[h] = MOCK_ROW[i];
    });
    const result = parseRow(record);
    expect(result.geoid).toBe('25001010100');
  });

  it('computes correct age bracket totals', () => {
    const record: Record<string, string> = {};
    MOCK_HEADERS.forEach((h, i) => {
      record[h] = MOCK_ROW[i];
    });
    const result = parseRow(record);

    // 65+: male(100+120+150+130+80+50) + female(95+110+140+120+75+45) = 630+585 = 1215
    expect(result.age.pop65plus).toBe(1215);

    // 85+: male(50) + female(45) = 95
    expect(result.age.pop85plus).toBe(95);

    // 55+: all male(200+80+90+100+120+150+130+80+50) + all female(180+70+85+95+110+140+120+75+45)
    // = 1000 + 920 = 1920
    expect(result.age.pop55plus).toBe(1920);
  });

  it('computes pop65plusWithDisability from B18101 sub-buckets', () => {
    const record: Record<string, string> = {};
    MOCK_HEADERS.forEach((h, i) => {
      record[h] = MOCK_ROW[i];
    });
    const result = parseRow(record);

    // B18101_016E(120) + B18101_019E(95) + B18101_035E(130) + B18101_038E(85) = 430
    expect(result.age.pop65plusWithDisability).toBe(430);
  });

  it('returns null disability when all B18101 vars are missing', () => {
    const record: Record<string, string> = {};
    MOCK_HEADERS.forEach((h, i) => {
      record[h] = MOCK_ROW[i];
    });
    // Set all disability vars to '-' (suppressed)
    record['B18101_016E'] = '-';
    record['B18101_019E'] = '-';
    record['B18101_035E'] = '-';
    record['B18101_038E'] = '-';
    const result = parseRow(record);

    expect(result.age.pop65plusWithDisability).toBeNull();
  });

  it('parses income, race, and language fields', () => {
    const record: Record<string, string> = {};
    MOCK_HEADERS.forEach((h, i) => {
      record[h] = MOCK_ROW[i];
    });
    const result = parseRow(record);

    expect(result.income.median).toBe(78500);
    expect(result.race.whiteNonHispanic).toBe(3500);
    expect(result.race.hispanicLatino).toBe(350);
    expect(result.language.spanish).toBe(500);
    expect(result.language.vietnamese).toBe(80);
  });
});

describe('fetchCensusData', () => {
  it('fetches and parses Census API response for MA', async () => {
    const mockFetch = makeMockFetch(MOCK_HEADERS, [MOCK_ROW]);
    const result = await fetchCensusData('test-key', '25', mockFetch as unknown as typeof fetch);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('api.census.gov');
    expect(url).toContain('key=test-key');
    expect(url).toContain('state:25');

    expect(result).toHaveLength(1);
    expect(result[0].geoid).toBe('25001010100');
    expect(result[0].totalPop).toBe(5000);
  });

  it('parameterizes on stateFips for TN', async () => {
    const tnRow = [...MOCK_ROW];
    tnRow[tnRow.length - 3] = '47';
    tnRow[tnRow.length - 2] = '013';
    tnRow[tnRow.length - 1] = '020100';
    tnRow[0] = 'Census Tract 201, Campbell County, Tennessee';

    const mockFetch = makeMockFetch(MOCK_HEADERS, [tnRow]);
    const result = await fetchCensusData('test-key', '47', mockFetch as unknown as typeof fetch);

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('state:47');

    expect(result).toHaveLength(1);
    expect(result[0].geoid).toBe('47013020100');
  });

  it('throws on non-ok response', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    });

    await expect(fetchCensusData('key', '25', mockFetch as unknown as typeof fetch)).rejects.toThrow(
      'Census API error: 500',
    );
  });

  it('throws when no data rows returned', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([MOCK_HEADERS]),
    });

    await expect(fetchCensusData('key', '25', mockFetch as unknown as typeof fetch)).rejects.toThrow(
      'no data rows',
    );
  });

  it('handles multiple rows', async () => {
    const row2 = [...MOCK_ROW];
    row2[row2.length - 3] = '25';
    row2[row2.length - 2] = '017';
    row2[row2.length - 1] = '345400';
    row2[0] = 'Census Tract 3454, Middlesex County, Massachusetts';

    const mockFetch = makeMockFetch(MOCK_HEADERS, [MOCK_ROW, row2]);
    const result = await fetchCensusData('key', '25', mockFetch as unknown as typeof fetch);

    expect(result).toHaveLength(2);
    expect(result[0].geoid).toBe('25001010100');
    expect(result[1].geoid).toBe('25017345400');
  });
});

import { describe, it, expect } from 'vitest';
import { parseUtilizationCsv, parseCsvLine } from '../utilization-rate-loader';

// Build a test CSV that matches the real CMS PUF structure.
// The real file has 110 columns; BENES_HH_CNT is at index 106.
const FILLER_HEADERS = Array.from({ length: 100 }, (_, i) => `col${i + 6}`).join(',');
const HEADER = `YEAR,BENE_GEO_LVL,BENE_GEO_DESC,BENE_GEO_CD,BENE_AGE_LVL,BENES_TOTAL_CNT,${FILLER_HEADERS},BENES_HH_CNT,BENES_HH_PCT,HH_EPISODES_PER_1000_BENES,HH_VISITS_PER_1000_BENES`;
const ZEROS = Array(100).fill('0').join(',');

function row(year: string, lvl: string, desc: string, cd: string, age: string, benes: string, hhCnt: string, hhPct: string, hhEp: string, hhVis: string) {
  return `${year},${lvl},${desc},${cd},${age},${benes},${ZEROS},${hhCnt},${hhPct},${hhEp},${hhVis}`;
}

const SAMPLE_CSV = [
  HEADER,
  row('2022', 'County', 'TN-Grundy', '47061', 'All', '4055', '154', '0.101', '389.5082', '3854.4619'),
  row('2022', 'County', 'MA-Middlesex', '25017', 'All', '280000', '8400', '0.03', '120.0', '900.0'),
  row('2022', 'National', 'National', '', 'All', '56000000', '2000000', '0.05', '200.0', '1500.0'),
  row('2022', 'County', 'TN-Anderson', '47001', 'All', '20142', '705', '0.0844', '275.6763', '1982.2839'),
].join('\n');

describe('parseCsvLine', () => {
  it('splits simple CSV', () => {
    expect(parseCsvLine('a,b,c')).toEqual(['a', 'b', 'c']);
  });

  it('handles quoted fields', () => {
    expect(parseCsvLine('"hello, world",b,c')).toEqual(['hello, world', 'b', 'c']);
  });
});

describe('parseUtilizationCsv', () => {
  it('parses county-level rates correctly', () => {
    const result = parseUtilizationCsv(SAMPLE_CSV);

    expect(result.size).toBe(3); // 3 County rows, National skipped
    expect(result.has('47061')).toBe(true);
    expect(result.has('25017')).toBe(true);
    expect(result.has('47001')).toBe(true);
  });

  it('extracts correct values for TN-Grundy', () => {
    const result = parseUtilizationCsv(SAMPLE_CSV);
    const grundy = result.get('47061')!;

    expect(grundy.countyFips).toBe('47061');
    expect(grundy.countyName).toBe('TN-Grundy');
    expect(grundy.beneficiariesTotal).toBe(4055);
    expect(grundy.homeHealthUsers).toBe(154);
    expect(grundy.homeHealthPct).toBeCloseTo(0.101, 3);
    expect(grundy.dataYear).toBe(2022);
  });

  it('filters by state FIPS when provided', () => {
    const tnOnly = parseUtilizationCsv(SAMPLE_CSV, '47');
    expect(tnOnly.size).toBe(2);
    expect(tnOnly.has('47061')).toBe(true);
    expect(tnOnly.has('47001')).toBe(true);
    expect(tnOnly.has('25017')).toBe(false);
  });

  it('skips National rows', () => {
    const result = parseUtilizationCsv(SAMPLE_CSV);
    for (const [, v] of result) {
      expect(v.countyName).not.toBe('National');
    }
  });

  it('skips rows with suppressed (*) HH data', () => {
    const csv = [
      HEADER,
      row('2022', 'County', 'AK-Aleutians East', '02013', 'All', '171', '*', '*', '*', '*'),
    ].join('\n');

    const result = parseUtilizationCsv(csv);
    expect(result.size).toBe(0);
  });

  it('returns empty map for empty CSV', () => {
    const result = parseUtilizationCsv('');
    expect(result.size).toBe(0);
  });
});

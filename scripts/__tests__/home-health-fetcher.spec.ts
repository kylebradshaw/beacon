import { describe, it, expect } from 'vitest';
import { parseHomeHealthCsv } from '../home-health-fetcher';

const SAMPLE_CSV = [
  'State,CMS Certification Number (CCN),Provider Name,Address,City/Town,ZIP Code,Telephone Number,Type of Ownership',
  'MA,225001,ACME HOME HEALTH,123 MAIN ST,BOSTON,02101,6175551234,PROPRIETARY',
  'MA,225002,CARE AT HOME,"456 OAK AVE, SUITE 2",WORCESTER,01601,5085559999,NON-PROFIT',
  'TN,447001,VOLUNTEER HOME HEALTH,789 MAPLE DR,NASHVILLE,37203,6155551111,PROPRIETARY',
  'TN,447002,SMOKY MOUNTAIN HH,100 RIDGE RD,KNOXVILLE,37901,8655552222,GOVERNMENT OPERATED',
  '', // blank trailing line
].join('\n');

describe('parseHomeHealthCsv', () => {
  it('filters records by state code', () => {
    const ma = parseHomeHealthCsv(SAMPLE_CSV, 'MA');
    expect(ma).toHaveLength(2);
    expect(ma[0].name).toBe('ACME HOME HEALTH');
    expect(ma[1].name).toBe('CARE AT HOME');

    const tn = parseHomeHealthCsv(SAMPLE_CSV, 'TN');
    expect(tn).toHaveLength(2);
    expect(tn[0].name).toBe('VOLUNTEER HOME HEALTH');
    expect(tn[1].name).toBe('SMOKY MOUNTAIN HH');
  });

  it('returns empty array for non-matching state', () => {
    const ca = parseHomeHealthCsv(SAMPLE_CSV, 'CA');
    expect(ca).toHaveLength(0);
  });

  it('handles quoted addresses with commas', () => {
    const ma = parseHomeHealthCsv(SAMPLE_CSV, 'MA');
    const careAtHome = ma.find((r) => r.name === 'CARE AT HOME');
    expect(careAtHome).toBeDefined();
    expect(careAtHome!.address).toBe('456 OAK AVE, SUITE 2');
  });

  it('extracts all fields correctly', () => {
    const tn = parseHomeHealthCsv(SAMPLE_CSV, 'TN');
    const vol = tn[0];
    expect(vol.state).toBe('TN');
    expect(vol.ccn).toBe('447001');
    expect(vol.name).toBe('VOLUNTEER HOME HEALTH');
    expect(vol.address).toBe('789 MAPLE DR');
    expect(vol.city).toBe('NASHVILLE');
    expect(vol.zip).toBe('37203');
    expect(vol.phone).toBe('6155551111');
    expect(vol.ownershipType).toBe('PROPRIETARY');
  });

  it('truncates ZIP to 5 digits', () => {
    const csv = [
      'State,CMS Certification Number (CCN),Provider Name,Address,City/Town,ZIP Code,Telephone Number,Type of Ownership',
      'MA,225003,ZIP TEST,1 TEST ST,BOSTON,021011234,6175550000,PROPRIETARY',
    ].join('\n');
    const result = parseHomeHealthCsv(csv, 'MA');
    expect(result[0].zip).toBe('02101');
  });

  it('skips rows with missing name, address, or city', () => {
    const csv = [
      'State,CMS Certification Number (CCN),Provider Name,Address,City/Town,ZIP Code,Telephone Number,Type of Ownership',
      'MA,225004,,123 MAIN ST,BOSTON,02101,6175550000,PROPRIETARY',
      'MA,225005,NO ADDRESS,,BOSTON,02101,6175550000,PROPRIETARY',
      'MA,225006,NO CITY,123 MAIN ST,,02101,6175550000,PROPRIETARY',
    ].join('\n');
    const result = parseHomeHealthCsv(csv, 'MA');
    expect(result).toHaveLength(0);
  });

  it('is case-insensitive on state filter', () => {
    const result = parseHomeHealthCsv(SAMPLE_CSV, 'ma');
    expect(result).toHaveLength(2);
  });

  it('handles empty CSV', () => {
    const result = parseHomeHealthCsv('', 'MA');
    expect(result).toHaveLength(0);
  });
});

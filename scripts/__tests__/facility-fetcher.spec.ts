import { describe, it, expect, vi } from 'vitest';
import { parseExcel, geocodeAddress } from '../facility-fetcher';
import * as XLSX from 'xlsx';

type DataRow = (string | number | null)[];

const BANNER_AND_HEADER: DataRow[] = [
  ['The Commonwealth of Massachusetts'],
  ['Executive Office of Health and Human Services'],
  ['Department of Public Health'],
  ['Division of Health Care Facility Licensure and Certification'],
  ['67 Forest Street, Marlborough, MA 01752'],
  ['617-753-8000'],
  [46090],
  ['Massachusetts Licensed or Certified Health Care Facility/Agency Listing'],
  ['Type of', 'DPH Facility', null, null, null, null, null, 'Bed Count', 'Adult Day Health'],
  [
    'Facility',
    'ID Number',
    'Name of Facility',
    'Street',
    'City/Town',
    'Zip Code',
    'Telephone',
    '(if applicable)',
    'Capacity (if applicable)',
  ],
];

function makeDphBuffer(dataRows: DataRow[]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([...BANNER_AND_HEADER, ...dataRows]);
  XLSX.utils.book_append_sheet(wb, ws, 'operatingstatus');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

describe('parseExcel', () => {
  it('extracts adult day health facilities from the real DPH schema', () => {
    const buffer = makeDphBuffer([
      [
        'Adult Day Health',
        'DALP',
        'GOLDEN WAY ADH',
        '107 BEAR HILL RD',
        'WALTHAM',
        '02451',
        '(781)555-0100',
        'Not Applicable',
        '            60',
      ],
      [
        'Nursing Home',
        '0320',
        'SOME NURSING HOME',
        '28 ESSEX ST',
        'LYNN',
        '01902',
        '(781)595-5500',
        '            46',
        'Not Applicable',
      ],
    ]);

    const result = parseExcel(buffer, 'Adult Day Health');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      facilityName: 'GOLDEN WAY ADH',
      address: '107 BEAR HILL RD',
      city: 'WALTHAM',
      state: 'MA',
      zip: '02451',
      capacity: 60,
    });
  });

  it('treats "Not Applicable" / blank capacity as 0', () => {
    const buffer = makeDphBuffer([
      [
        'Adult Day Health',
        'DAAA',
        'TEST FACILITY A',
        '1 MAIN ST',
        'BOSTON',
        '02101',
        '(617)555-0000',
        'Not Applicable',
        'Not Applicable',
      ],
      [
        'Adult Day Health',
        'DABB',
        'TEST FACILITY B',
        '2 MAIN ST',
        'BOSTON',
        '02101',
        '(617)555-0001',
        'Not Applicable',
        null,
      ],
    ]);

    const result = parseExcel(buffer, 'Adult Day Health');
    expect(result).toHaveLength(2);
    expect(result[0].capacity).toBe(0);
    expect(result[1].capacity).toBe(0);
  });

  it('skips rows missing name, address, or city', () => {
    const buffer = makeDphBuffer([
      [
        'Adult Day Health',
        'D001',
        '',
        '1 MAIN ST',
        'BOSTON',
        '02101',
        '(617)555-0000',
        'Not Applicable',
        '30',
      ],
      [
        'Adult Day Health',
        'D002',
        'TEST',
        '',
        'BOSTON',
        '02101',
        '(617)555-0000',
        'Not Applicable',
        '30',
      ],
      [
        'Adult Day Health',
        'D003',
        'TEST',
        '3 MAIN ST',
        '',
        '02101',
        '(617)555-0000',
        'Not Applicable',
        '30',
      ],
    ]);

    const result = parseExcel(buffer, 'Adult Day Health');
    expect(result).toHaveLength(0);
  });

  it('ignores rows whose facility type does not match', () => {
    const buffer = makeDphBuffer([
      [
        'Nursing Home',
        '0320',
        'SOME NURSING HOME',
        '28 ESSEX ST',
        'LYNN',
        '01902',
        '(781)595-5500',
        '            46',
        'Not Applicable',
      ],
      [
        'Clinic',
        'C001',
        'SOME CLINIC',
        '1 CLINIC WAY',
        'BOSTON',
        '02101',
        '(617)555-1234',
        'Not Applicable',
        'Not Applicable',
      ],
    ]);

    const result = parseExcel(buffer, 'Adult Day Health');
    expect(result).toHaveLength(0);
  });

  it('reads Bed Count column when facility type is not Adult Day Health', () => {
    const buffer = makeDphBuffer([
      [
        'Nursing Home',
        '0320',
        'ABBOTT REHAB',
        '28 ESSEX ST',
        'LYNN',
        '01902',
        '(781)595-5500',
        '            46',
        'Not Applicable',
      ],
    ]);

    const result = parseExcel(buffer, 'Nursing Home');
    expect(result).toHaveLength(1);
    expect(result[0].capacity).toBe(46);
  });
});

describe('geocodeAddress', () => {
  it('returns coordinates from Census Geocoder response', async () => {
    const mockResponse = {
      result: {
        addressMatches: [
          { coordinates: { x: -71.2357, y: 42.3917 } },
        ],
      },
    };
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    const result = await geocodeAddress('107 Bear Hill Rd', 'Waltham', 'MA', '02451', mockFetch);

    expect(result).toEqual({ lat: 42.3917, lng: -71.2357 });
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('geocoding.geo.census.gov'));
  });

  it('returns null when no matches found', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: { addressMatches: [] } }),
    });

    const result = await geocodeAddress('Nowhere', 'Fake', 'MA', '00000', mockFetch);
    expect(result).toBeNull();
  });

  it('returns null on HTTP error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: false });
    const result = await geocodeAddress('Test', 'Test', 'MA', '00000', mockFetch);
    expect(result).toBeNull();
  });

  it('returns null on network error', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('network'));
    const result = await geocodeAddress('Test', 'Test', 'MA', '00000', mockFetch);
    expect(result).toBeNull();
  });
});

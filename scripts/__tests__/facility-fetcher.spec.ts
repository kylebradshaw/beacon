import { describe, it, expect, vi } from 'vitest';
import { parseExcel, geocodeAddress } from '../facility-fetcher';
import * as XLSX from 'xlsx';

function makeExcelBuffer(rows: Record<string, unknown>[]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return out;
}

describe('parseExcel', () => {
  it('extracts adult daycare facilities from Excel data', () => {
    const rows = [
      {
        'Facility Name': 'Golden Way ADH',
        'Facility Type': 'Adult Day Health',
        Address: '107 Bear Hill Rd',
        City: 'Waltham',
        State: 'MA',
        Zip: '02451',
        Capacity: 60,
      },
      {
        'Facility Name': 'Some Nursing Home',
        'Facility Type': 'Nursing Facility',
        Address: '200 Main St',
        City: 'Boston',
        State: 'MA',
        Zip: '02101',
        Capacity: 120,
      },
    ];
    const buffer = makeExcelBuffer(rows);
    const result = parseExcel(buffer, 'Adult Day Health');

    expect(result).toHaveLength(1);
    expect(result[0].facilityName).toBe('Golden Way ADH');
    expect(result[0].address).toBe('107 Bear Hill Rd');
    expect(result[0].city).toBe('Waltham');
    expect(result[0].capacity).toBe(60);
  });

  it('handles missing capacity as 0', () => {
    const rows = [
      {
        'Facility Name': 'Test Facility',
        'Facility Type': 'Adult Day Health',
        Address: '1 Main St',
        City: 'Boston',
        State: 'MA',
        Zip: '02101',
      },
    ];
    const buffer = makeExcelBuffer(rows);
    const result = parseExcel(buffer, 'Adult Day Health');

    expect(result).toHaveLength(1);
    expect(result[0].capacity).toBe(0);
  });

  it('skips rows missing name or address', () => {
    const rows = [
      {
        'Facility Name': '',
        'Facility Type': 'Adult Day Health',
        Address: '1 Main St',
        City: 'Boston',
      },
      {
        'Facility Name': 'Test',
        'Facility Type': 'Adult Day Health',
        Address: '',
        City: 'Boston',
      },
    ];
    const buffer = makeExcelBuffer(rows);
    const result = parseExcel(buffer, 'Adult Day Health');
    expect(result).toHaveLength(0);
  });

  it('includes all rows when no type column exists', () => {
    const rows = [
      { 'Facility Name': 'Test A', Address: '1 Main', City: 'Boston' },
      { 'Facility Name': 'Test B', Address: '2 Main', City: 'Lynn' },
    ];
    const buffer = makeExcelBuffer(rows);
    const result = parseExcel(buffer);
    expect(result).toHaveLength(2);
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

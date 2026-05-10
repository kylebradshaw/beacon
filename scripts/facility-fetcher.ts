import * as XLSX from 'xlsx';
import type { FacilityData } from './types';
import { getCached, setCached } from './geocode-cache';

const GEOCODE_BASE = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';

export interface RawFacilityRow {
  facilityName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  capacity: number;
}

/**
 * Parse the MA DPH "Licensed or Certified Health Care Facility/Agency Listing" Excel.
 *
 * Schema (from the real file):
 *   - Sheet: "operatingstatus" (first sheet as fallback).
 *   - Rows 0–7: banner/title (agency name, address, etc.).
 *   - Row 8:  header part 1 (top line of a two-line header). Col 7="Bed Count", col 8="Adult Day Health".
 *   - Row 9:  header part 2. Cols: Facility type | ID | Name | Street | City/Town | Zip | Telephone | (bed count) | (ADH capacity).
 *   - Rows 10+: data. Col 0 holds the facility type as a literal string.
 *
 * For "Adult Day Health" rows capacity lives in column 8; for other facility types (e.g. Nursing
 * Home) it lives in column 7. Both columns use the literal string "Not Applicable" when unused.
 */
const COL_TYPE = 0;
const COL_NAME = 2;
const COL_STREET = 3;
const COL_CITY = 4;
const COL_ZIP = 5;
const COL_BED_COUNT = 7;
const COL_ADH_CAPACITY = 8;

function parseCapacity(value: unknown): number {
  if (value == null) return 0;
  const s = String(value).trim();
  if (!s || /not applicable/i.test(s) || s === 'N/A') return 0;
  const digits = s.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return isNaN(n) ? 0 : n;
}

function cellString(value: unknown): string {
  return value == null ? '' : String(value).trim();
}

export function parseExcel(
  buffer: ArrayBuffer,
  facilityType = 'Adult Day Health',
): RawFacilityRow[] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName =
    workbook.SheetNames.find((n) => /operat/i.test(n)) ?? workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
  });

  const targetLower = facilityType.toLowerCase();
  const isAdh = targetLower === 'adult day health';
  const capacityCol = isAdh ? COL_ADH_CAPACITY : COL_BED_COUNT;

  const facilities: RawFacilityRow[] = [];

  for (const row of rows) {
    if (!Array.isArray(row) || row.length <= capacityCol) continue;

    const type = cellString(row[COL_TYPE]).toLowerCase();
    if (type !== targetLower) continue;

    const name = cellString(row[COL_NAME]);
    const address = cellString(row[COL_STREET]);
    const city = cellString(row[COL_CITY]);
    const zip = cellString(row[COL_ZIP]);
    const capacity = parseCapacity(row[capacityCol]);

    if (name && address && city) {
      facilities.push({
        facilityName: name,
        address,
        city,
        state: 'MA',
        zip,
        capacity,
      });
    }
  }

  return facilities;
}

export async function geocodeAddress(
  address: string,
  city: string,
  state: string,
  zip: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ lat: number; lng: number } | null> {
  const cached = getCached(address, city, state, zip);
  if (cached.hit) return cached.value;

  const oneLine = `${address}, ${city}, ${state} ${zip}`;
  const url = `${GEOCODE_BASE}?address=${encodeURIComponent(oneLine)}&benchmark=Public_AR_Current&format=json`;

  let result: { lat: number; lng: number } | null = null;
  try {
    const response = await fetchFn(url);
    if (response.ok) {
      const data = await response.json();
      const match = data?.result?.addressMatches?.[0];
      if (match?.coordinates) {
        result = { lat: match.coordinates.y, lng: match.coordinates.x };
      }
    }
  } catch {
    result = null;
  }
  setCached(address, city, state, zip, result);
  return result;
}

export async function fetchFacilities(
  excelBuffer: ArrayBuffer,
  fetchFn: typeof fetch = fetch,
  facilityType = 'Adult Day Health',
): Promise<FacilityData[]> {
  const rawFacilities = parseExcel(excelBuffer, facilityType);
  console.log(`  Parsed ${rawFacilities.length} ${facilityType} facilities from Excel`);

  const facilities: FacilityData[] = [];
  let geocoded = 0;
  let failed = 0;

  for (const raw of rawFacilities) {
    const coords = await geocodeAddress(raw.address, raw.city, raw.state, raw.zip, fetchFn);
    if (coords) {
      geocoded++;
      facilities.push({
        name: raw.facilityName,
        address: raw.address,
        city: raw.city,
        state: raw.state,
        zip: raw.zip,
        capacity: raw.capacity,
        lat: coords.lat,
        lng: coords.lng,
        source: 'dph',
        serviceType: 'adult-daycare',
      });
    } else {
      failed++;
      console.warn(`  Failed to geocode: ${raw.facilityName} at ${raw.address}, ${raw.city}`);
    }
  }

  console.log(`  Geocoded ${geocoded}, failed ${failed}`);
  return facilities;
}

import * as XLSX from 'xlsx';
import type { FacilityData } from './types';

const GEOCODE_BASE = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';

export interface RawFacilityRow {
  facilityName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  capacity: number;
}

export function parseExcel(
  buffer: ArrayBuffer,
  facilityType = 'Adult Day Health',
): RawFacilityRow[] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(sheet);

  const facilities: RawFacilityRow[] = [];

  for (const row of rows) {
    const typeCol = findColumn(row, ['facility type', 'type', 'fac_type', 'factype']);
    if (typeCol && !String(row[typeCol]).toLowerCase().includes(facilityType.toLowerCase())) {
      continue;
    }

    const name = findValue(row, ['facility name', 'name', 'fac_name', 'facname', 'facility']);
    const address = findValue(row, ['address', 'street', 'street address', 'addr']);
    const city = findValue(row, ['city', 'town']);
    const state = findValue(row, ['state']) || 'MA';
    const zip = findValue(row, ['zip', 'zipcode', 'zip code', 'postal']);
    const capacity = parseInt(
      findValue(row, ['capacity', 'licensed capacity', 'beds', 'licensed beds']) || '0',
      10,
    );

    if (name && address && city) {
      facilities.push({
        facilityName: name,
        address,
        city,
        state,
        zip: zip || '',
        capacity: isNaN(capacity) ? 0 : capacity,
      });
    }
  }

  return facilities;
}

function findColumn(row: Record<string, unknown>, candidates: string[]): string | null {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const match = keys.find((k) => k.toLowerCase().trim() === candidate.toLowerCase());
    if (match) return match;
  }
  return null;
}

function findValue(row: Record<string, unknown>, candidates: string[]): string {
  const col = findColumn(row, candidates);
  if (!col) return '';
  const val = row[col];
  return val != null ? String(val).trim() : '';
}

export async function geocodeAddress(
  address: string,
  city: string,
  state: string,
  zip: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ lat: number; lng: number } | null> {
  const oneLine = `${address}, ${city}, ${state} ${zip}`;
  const url = `${GEOCODE_BASE}?address=${encodeURIComponent(oneLine)}&benchmark=Public_AR_Current&format=json`;

  try {
    const response = await fetchFn(url);
    if (!response.ok) return null;

    const data = await response.json();
    const match = data?.result?.addressMatches?.[0];
    if (!match?.coordinates) return null;

    return {
      lat: match.coordinates.y,
      lng: match.coordinates.x,
    };
  } catch {
    return null;
  }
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
      });
    } else {
      failed++;
      console.warn(`  Failed to geocode: ${raw.facilityName} at ${raw.address}, ${raw.city}`);
    }
  }

  console.log(`  Geocoded ${geocoded}, failed ${failed}`);
  return facilities;
}

import { readFileSync } from 'fs';
import { parseCsvLine } from './utilization-rate-loader';
import { geocodeAddress } from './facility-fetcher';
import type { FacilityData } from './types';

export interface HomeHealthRecord {
  state: string;
  ccn: string;
  name: string;
  address: string;
  city: string;
  zip: string;
  phone: string;
  ownershipType: string;
}

/**
 * Parse the CMS Home Health Compare CSV and extract provider records
 * for the given 2-letter state code.
 */
export function parseHomeHealthCsv(
  csvContent: string,
  stateFilter: string,
): HomeHealthRecord[] {
  const lines = csvContent.split('\n');
  if (lines.length < 2) {
    console.warn('HomeHealthFetcher: CSV has no data rows');
    return [];
  }

  const headers = parseCsvLine(lines[0]);
  const colIdx = (name: string): number => {
    const idx = headers.indexOf(name);
    if (idx === -1) throw new Error(`HomeHealthFetcher: missing column "${name}"`);
    return idx;
  };

  const iState = colIdx('State');
  const iCcn = colIdx('CMS Certification Number (CCN)');
  const iName = colIdx('Provider Name');
  const iAddress = colIdx('Address');
  const iCity = colIdx('City/Town');
  const iZip = colIdx('ZIP Code');
  const iPhone = colIdx('Telephone Number');
  const iOwnership = colIdx('Type of Ownership');

  const records: HomeHealthRecord[] = [];
  const upperFilter = stateFilter.toUpperCase();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const cols = parseCsvLine(line);
    const state = (cols[iState] ?? '').trim().toUpperCase();
    if (state !== upperFilter) continue;

    const name = (cols[iName] ?? '').trim();
    const address = (cols[iAddress] ?? '').trim();
    const city = (cols[iCity] ?? '').trim();

    if (!name || !address || !city) continue;

    records.push({
      state,
      ccn: (cols[iCcn] ?? '').trim(),
      name,
      address,
      city,
      zip: (cols[iZip] ?? '').trim().slice(0, 5),
      phone: (cols[iPhone] ?? '').trim(),
      ownershipType: (cols[iOwnership] ?? '').trim(),
    });
  }

  return records;
}

/**
 * Load CMS Home Health Compare CSV, filter by state, geocode, and return FacilityData[].
 */
export async function fetchHomeHealthFacilities(
  csvPath: string,
  stateCode: string,
  fetchFn: typeof fetch = fetch,
): Promise<FacilityData[]> {
  const raw = readFileSync(csvPath, 'utf-8');
  const records = parseHomeHealthCsv(raw, stateCode);
  console.log(`  Parsed ${records.length} home health records for ${stateCode}`);

  const facilities: FacilityData[] = [];
  let geocoded = 0;
  let geocodeFailed = 0;

  for (const rec of records) {
    const coords = await geocodeAddress(rec.address, rec.city, rec.state, rec.zip, fetchFn);
    if (!coords) {
      geocodeFailed++;
      continue;
    }
    geocoded++;

    facilities.push({
      name: rec.name,
      address: rec.address,
      city: rec.city,
      state: rec.state,
      zip: rec.zip,
      capacity: 0,
      lat: coords.lat,
      lng: coords.lng,
      source: 'cms',
      serviceType: 'home-health',
      phone: rec.phone || undefined,
    });
  }

  console.log(`  Home health: ${geocoded} geocoded, ${geocodeFailed} failed`);
  return facilities;
}

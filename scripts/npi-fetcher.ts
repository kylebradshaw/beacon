import type { FacilityData } from './types';
import { geocodeAddress } from './facility-fetcher';

const NPI_BASE = 'https://npiregistry.cms.hhs.gov/api/';
const PAGE_SIZE = 200;

interface NpiAddress {
  address_1?: string;
  address_2?: string;
  address_purpose?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  telephone_number?: string;
}

interface NpiTaxonomy {
  code?: string;
  desc?: string;
  primary?: boolean;
  state?: string;
}

interface NpiResult {
  number: string;
  enumeration_type: string;
  basic?: {
    organization_name?: string;
    status?: string;
  };
  addresses?: NpiAddress[];
  taxonomies?: NpiTaxonomy[];
}

interface NpiResponse {
  result_count: number;
  results: NpiResult[];
}

function pickLocationAddress(addresses: NpiAddress[] | undefined): NpiAddress | null {
  if (!addresses || addresses.length === 0) return null;
  return (
    addresses.find((a) => a.address_purpose === 'LOCATION') ??
    addresses.find((a) => a.address_purpose === 'PRIMARY') ??
    addresses[0]
  );
}

function normalizeZip(postal: string | undefined): string {
  if (!postal) return '';
  const digits = postal.replace(/\D/g, '');
  return digits.slice(0, 5);
}

/**
 * Query NPI Registry for Adult Day Care facilities in MA. NPI-2 (organizations)
 * only, active status, deduped by NPI number.
 */
export async function fetchNpiFacilities(
  state = 'MA',
  taxonomyDescription = 'Adult Day Care',
  fetchFn: typeof fetch = fetch,
): Promise<FacilityData[]> {
  const raw: NpiResult[] = [];
  let skip = 0;

  while (true) {
    const url = new URL(NPI_BASE);
    url.searchParams.set('version', '2.1');
    url.searchParams.set('taxonomy_description', taxonomyDescription);
    url.searchParams.set('state', state);
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('skip', String(skip));

    const response = await fetchFn(url.toString());
    if (!response.ok) {
      throw new Error(`NPI API error: ${response.status} ${response.statusText}`);
    }
    const data = (await response.json()) as NpiResponse;

    raw.push(...data.results);

    if (data.results.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;

    // NPI API hard caps skip at 1000
    if (skip >= 1200) break;
  }

  console.log(`  Fetched ${raw.length} raw NPI records`);

  const seen = new Set<string>();
  const facilities: FacilityData[] = [];
  let skipped = 0;
  let geocoded = 0;
  let geocodeFailed = 0;

  for (const rec of raw) {
    if (rec.enumeration_type !== 'NPI-2') {
      skipped++;
      continue;
    }
    if (rec.basic?.status && rec.basic.status !== 'A') {
      skipped++;
      continue;
    }
    if (seen.has(rec.number)) continue;
    seen.add(rec.number);

    const addr = pickLocationAddress(rec.addresses);
    const name = rec.basic?.organization_name?.trim();
    if (!name || !addr?.address_1 || !addr.city || !addr.state) {
      skipped++;
      continue;
    }

    const zip = normalizeZip(addr.postal_code);
    const coords = await geocodeAddress(addr.address_1, addr.city, addr.state, zip, fetchFn);
    if (!coords) {
      geocodeFailed++;
      continue;
    }
    geocoded++;

    facilities.push({
      name,
      address: addr.address_1,
      city: addr.city,
      state: addr.state,
      zip,
      capacity: 0,
      lat: coords.lat,
      lng: coords.lng,
      source: 'npi',
      serviceType: 'adult-daycare',
      npi: rec.number,
      phone: addr.telephone_number,
    });
  }

  console.log(`  NPI: ${geocoded} geocoded, ${geocodeFailed} failed, ${skipped} skipped`);
  return facilities;
}

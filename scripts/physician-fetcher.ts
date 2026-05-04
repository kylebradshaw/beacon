import { createReadStream, existsSync } from 'fs';
import { createInterface } from 'readline';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { geocodeAddress as censusGeocode } from './facility-fetcher';
import { parseCsvLine } from './utilization-rate-loader';

// ============================================================================
// Geriatric taxonomy scope (per PRD §"Provider taxonomy scope")
// ============================================================================

export const GERIATRIC_TAXONOMY_CODES = [
  '207QG0300X', // Family Medicine / Geriatric Medicine
  '363LG0600X', // Nurse Practitioner, Gerontology
  '364SG0600X', // Clinical Nurse Specialist, Gerontology
] as const;

export type GeriatricTaxonomy = (typeof GERIATRIC_TAXONOMY_CODES)[number];

const TAXONOMY_SET = new Set<string>(GERIATRIC_TAXONOMY_CODES);

export function isGeriatricTaxonomy(code: string): code is GeriatricTaxonomy {
  return TAXONOMY_SET.has(code);
}

// ============================================================================
// Source-record shapes
// ============================================================================

export interface NppesIndividualRecord {
  npi: string;
  enumerationType: 'NPI-1' | 'NPI-2';
  state: string; // 2-letter
  firstName: string;
  lastName: string;
  credential: string | null;
  taxonomyCodes: string[];
  practiceName: string | null;
  practiceStreet: string;
  practiceCity: string;
  practiceState: string;
  practiceZip: string;
  enumerationYear: number | null;
}

export interface PhysicianRecord {
  npi: string;
  name: string;
  taxonomy: GeriatricTaxonomy;
  practiceName: string | null;
  practiceStreet: string;
  practiceCity: string;
  practiceState: string;
  practiceZip: string;
  enumerationYear: number | null;
}

export function filterGeriatricPhysicians(
  rows: NppesIndividualRecord[],
  stateCode: string,
): PhysicianRecord[] {
  const upperState = stateCode.toUpperCase();
  const result: PhysicianRecord[] = [];

  for (const row of rows) {
    if (row.enumerationType !== 'NPI-1') continue;
    if (row.state.toUpperCase() !== upperState) continue;

    const taxonomy = row.taxonomyCodes.find(isGeriatricTaxonomy);
    if (!taxonomy) continue;

    const credential = row.credential?.trim();
    const fullName = credential
      ? `${row.firstName} ${row.lastName}, ${credential}`
      : `${row.firstName} ${row.lastName}`;

    result.push({
      npi: row.npi,
      name: fullName.trim(),
      taxonomy,
      practiceName: row.practiceName,
      practiceStreet: row.practiceStreet,
      practiceCity: row.practiceCity,
      practiceState: row.practiceState,
      practiceZip: row.practiceZip,
      enumerationYear: row.enumerationYear,
    });
  }

  return result;
}

// ============================================================================
// CMS Medicare Physician & Other Practitioners — by Provider
// Honors small-cell suppression: Tot_Benes in [1, 10] or "*" → null + flag.
// ============================================================================

export interface MedicareBenes {
  npi: string;
  totBenes: number | null;
  suppressed: boolean;
  year: number;
}

function findHeader(headers: string[], names: string[]): number {
  for (const n of names) {
    const lower = n.toLowerCase();
    const i = headers.findIndex((h) => h.trim().toLowerCase() === lower);
    if (i !== -1) return i;
  }
  return -1;
}

export function parseMedicarePufCsv(
  csv: string,
  npisToInclude?: Set<string>,
): Map<string, MedicareBenes> {
  const result = new Map<string, MedicareBenes>();
  const lines = csv.split('\n');
  if (lines.length < 2) return result;

  const headers = parseCsvLine(lines[0]);
  const iNpi = findHeader(headers, ['Rndrng_NPI', 'NPI']);
  const iBenes = findHeader(headers, ['Tot_Benes', 'Bene_Cnt']);
  const iYear = findHeader(headers, ['Year', 'YEAR']);
  if (iNpi === -1 || iBenes === -1 || iYear === -1) {
    throw new Error(
      `MedicarePuf: required columns missing (need Rndrng_NPI, Tot_Benes, Year)`,
    );
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const npi = cols[iNpi]?.trim();
    if (!npi) continue;
    if (npisToInclude && !npisToInclude.has(npi)) continue;

    const yearRaw = cols[iYear]?.trim() ?? '';
    const year = parseInt(yearRaw, 10);
    if (isNaN(year)) continue;

    const beneRaw = (cols[iBenes] ?? '').trim();
    let totBenes: number | null = null;
    let suppressed = false;
    if (!beneRaw || beneRaw === '*') {
      suppressed = true;
    } else {
      const n = parseFloat(beneRaw);
      if (!isNaN(n)) {
        if (n >= 1 && n <= 10) {
          suppressed = true;
        } else {
          totBenes = n;
        }
      }
    }

    const existing = result.get(npi);
    if (!existing || year > existing.year) {
      result.set(npi, { npi, totBenes, suppressed, year });
    }
  }

  return result;
}

// ============================================================================
// CMS Doctors & Clinicians National Downloadable File
// Column names drift across CMS releases — handle common aliases.
// ============================================================================

export interface DoctorsClinicianRow {
  npi: string;
  acceptingNewMedicare: boolean | null;
  graduationYear: number | null;
}

function parseGraduationYear(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const yearMatch = trimmed.match(/(\d{4})/);
  if (!yearMatch) return null;
  const year = parseInt(yearMatch[1], 10);
  if (year < 1900 || year > 2100) return null;
  return year;
}

function parseYesNo(raw: string | undefined): boolean | null {
  if (!raw) return null;
  const t = raw.trim().toUpperCase();
  if (t === 'Y' || t === 'YES' || t === 'TRUE' || t === '1') return true;
  if (t === 'N' || t === 'NO' || t === 'FALSE' || t === '0') return false;
  return null;
}

export function parseDoctorsCliniciansCsv(
  csv: string,
  npisToInclude?: Set<string>,
): Map<string, DoctorsClinicianRow> {
  const result = new Map<string, DoctorsClinicianRow>();
  const lines = csv.split('\n');
  if (lines.length < 2) return result;

  const headers = parseCsvLine(lines[0]);
  const iNpi = findHeader(headers, ['NPI']);
  if (iNpi === -1) throw new Error('DoctorsClinicians: missing NPI column');
  const iAccept = findHeader(headers, [
    'accepting_new_patients',
    'Acc_new_pts',
    'Accpt_New_Mdcr_Pts',
  ]);
  const iGrad = findHeader(headers, ['Grd_yr', 'grd_yr', 'Med_sch_grad_dt']);

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const npi = cols[iNpi]?.trim();
    if (!npi) continue;
    if (npisToInclude && !npisToInclude.has(npi)) continue;

    const acceptingNewMedicare =
      iAccept !== -1 ? parseYesNo(cols[iAccept]) : null;
    const graduationYear =
      iGrad !== -1 ? parseGraduationYear(cols[iGrad]) : null;

    // Doctors & Clinicians has one row per practice location per NPI;
    // collapse to first non-null we encounter for each field.
    const existing = result.get(npi);
    if (!existing) {
      result.set(npi, { npi, acceptingNewMedicare, graduationYear });
    } else {
      result.set(npi, {
        npi,
        acceptingNewMedicare:
          existing.acceptingNewMedicare ?? acceptingNewMedicare,
        graduationYear: existing.graduationYear ?? graduationYear,
      });
    }
  }

  return result;
}

// ============================================================================
// Streaming variants — required for full-national CMS files that exceed
// Node's max string length (~512MB) when read with readFileSync.
// ============================================================================

export async function streamMedicarePufCsv(
  path: string,
  npisToInclude?: Set<string>,
): Promise<Map<string, MedicareBenes>> {
  const result = new Map<string, MedicareBenes>();
  const rl = createInterface({
    input: createReadStream(path, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });

  let iNpi = -1;
  let iBenes = -1;
  let iYear = -1;
  let isFirstLine = true;

  for await (const rawLine of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      const headers = parseCsvLine(rawLine);
      iNpi = findHeader(headers, ['Rndrng_NPI', 'NPI']);
      iBenes = findHeader(headers, ['Tot_Benes', 'Bene_Cnt']);
      iYear = findHeader(headers, ['Year', 'YEAR']);
      if (iNpi === -1 || iBenes === -1 || iYear === -1) {
        throw new Error(
          `MedicarePuf: required columns missing (need Rndrng_NPI, Tot_Benes, Year)`,
        );
      }
      continue;
    }

    const line = rawLine.trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const npi = cols[iNpi]?.trim();
    if (!npi) continue;
    if (npisToInclude && !npisToInclude.has(npi)) continue;

    const yearRaw = cols[iYear]?.trim() ?? '';
    const year = parseInt(yearRaw, 10);
    if (isNaN(year)) continue;

    const beneRaw = (cols[iBenes] ?? '').trim();
    let totBenes: number | null = null;
    let suppressed = false;
    if (!beneRaw || beneRaw === '*') {
      suppressed = true;
    } else {
      const n = parseFloat(beneRaw);
      if (!isNaN(n)) {
        if (n >= 1 && n <= 10) {
          suppressed = true;
        } else {
          totBenes = n;
        }
      }
    }

    const existing = result.get(npi);
    if (!existing || year > existing.year) {
      result.set(npi, { npi, totBenes, suppressed, year });
    }
  }

  return result;
}

export async function streamDoctorsCliniciansCsv(
  path: string,
  npisToInclude?: Set<string>,
): Promise<Map<string, DoctorsClinicianRow>> {
  const result = new Map<string, DoctorsClinicianRow>();
  const rl = createInterface({
    input: createReadStream(path, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });

  let iNpi = -1;
  let iAccept = -1;
  let iGrad = -1;
  let isFirstLine = true;

  for await (const rawLine of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      const headers = parseCsvLine(rawLine);
      iNpi = findHeader(headers, ['NPI']);
      if (iNpi === -1) throw new Error('DoctorsClinicians: missing NPI column');
      iAccept = findHeader(headers, [
        'accepting_new_patients',
        'Acc_new_pts',
        'Accpt_New_Mdcr_Pts',
      ]);
      iGrad = findHeader(headers, ['Grd_yr', 'grd_yr', 'Med_sch_grad_dt']);
      continue;
    }

    const line = rawLine.trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const npi = cols[iNpi]?.trim();
    if (!npi) continue;
    if (npisToInclude && !npisToInclude.has(npi)) continue;

    const acceptingNewMedicare =
      iAccept !== -1 ? parseYesNo(cols[iAccept]) : null;
    const graduationYear =
      iGrad !== -1 ? parseGraduationYear(cols[iGrad]) : null;

    const existing = result.get(npi);
    if (!existing) {
      result.set(npi, { npi, acceptingNewMedicare, graduationYear });
    } else {
      result.set(npi, {
        npi,
        acceptingNewMedicare:
          existing.acceptingNewMedicare ?? acceptingNewMedicare,
        graduationYear: existing.graduationYear ?? graduationYear,
      });
    }
  }

  return result;
}

// ============================================================================
// Geocoding with Nominatim fallback
// ============================================================================

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search';

async function geocodeNominatim(
  address: string,
  city: string,
  state: string,
  zip: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ lat: number; lng: number } | null> {
  const q = `${address}, ${city}, ${state} ${zip}, USA`;
  const url = `${NOMINATIM_BASE}?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=us`;
  try {
    const resp = await fetchFn(url, {
      headers: { 'User-Agent': 'beacon-physician-fetcher/0.1' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Array<{ lat?: string; lon?: string }>;
    const first = data?.[0];
    if (!first?.lat || !first?.lon) return null;
    return { lat: parseFloat(first.lat), lng: parseFloat(first.lon) };
  } catch {
    return null;
  }
}

export async function geocodeWithFallback(
  address: string,
  city: string,
  state: string,
  zip: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ lat: number; lng: number } | null> {
  const census = await censusGeocode(address, city, state, zip, fetchFn);
  if (census) return census;
  return geocodeNominatim(address, city, state, zip, fetchFn);
}

// ============================================================================
// GeoJSON builder
// ============================================================================

export interface PhysicianFeatureProperties {
  npi: string;
  name: string;
  taxonomy: GeriatricTaxonomy;
  practiceName: string | null;
  practiceAddress: string;
  medicareBenes: number | null;
  medicareSuppressed: boolean;
  acceptingNewMedicare: boolean | null;
  graduationYear: number | null;
  cmsDataYear: number;
}

export interface JoinedPhysician {
  record: PhysicianRecord;
  coords: { lat: number; lng: number };
  benes: MedicareBenes | null;
  carecompare: DoctorsClinicianRow | null;
}

export function buildPhysicianFeature(
  joined: JoinedPhysician,
  cmsDataYear: number,
): Feature<Point, PhysicianFeatureProperties> {
  const { record, coords, benes, carecompare } = joined;
  const practiceAddress = `${record.practiceStreet}, ${record.practiceCity}`;

  return {
    type: 'Feature',
    properties: {
      npi: record.npi,
      name: record.name,
      taxonomy: record.taxonomy,
      practiceName: record.practiceName,
      practiceAddress,
      medicareBenes: benes?.totBenes ?? null,
      medicareSuppressed: benes?.suppressed ?? false,
      acceptingNewMedicare: carecompare?.acceptingNewMedicare ?? null,
      graduationYear: carecompare?.graduationYear ?? record.enumerationYear,
      cmsDataYear,
    },
    geometry: {
      type: 'Point',
      coordinates: [coords.lng, coords.lat],
    },
  };
}

export function buildPhysicianGeoJson(
  joined: JoinedPhysician[],
  cmsDataYear: number,
): FeatureCollection<Point, PhysicianFeatureProperties> {
  return {
    type: 'FeatureCollection',
    features: joined.map((j) => buildPhysicianFeature(j, cmsDataYear)),
  };
}

// ============================================================================
// NPI Registry API fetch (network)
// ============================================================================

const NPI_API_BASE = 'https://npiregistry.cms.hhs.gov/api/';
const NPI_PAGE_SIZE = 200;

interface NpiApiAddress {
  address_1?: string;
  address_2?: string;
  address_purpose?: string;
  city?: string;
  state?: string;
  postal_code?: string;
}

interface NpiApiTaxonomy {
  code?: string;
  desc?: string;
  primary?: boolean;
  state?: string;
}

interface NpiApiResult {
  number: string;
  enumeration_type: string;
  basic?: {
    first_name?: string;
    last_name?: string;
    organization_name?: string;
    credential?: string;
    enumeration_date?: string;
    status?: string;
  };
  addresses?: NpiApiAddress[];
  taxonomies?: NpiApiTaxonomy[];
}

interface NpiApiResponse {
  result_count: number;
  results: NpiApiResult[];
}

const TAXONOMY_DESCRIPTIONS = ['Geriatric Medicine', 'Gerontology'] as const;

function pickLocationAddress(
  addresses: NpiApiAddress[] | undefined,
): NpiApiAddress | null {
  if (!addresses || addresses.length === 0) return null;
  return (
    addresses.find((a) => a.address_purpose === 'LOCATION') ??
    addresses.find((a) => a.address_purpose === 'PRIMARY') ??
    addresses[0]
  );
}

function normalizeZip(postal: string | undefined): string {
  if (!postal) return '';
  return postal.replace(/\D/g, '').slice(0, 5);
}

function parseEnumerationYear(date: string | undefined): number | null {
  if (!date) return null;
  const m = date.match(/^(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

export async function fetchNppesPhysicians(
  stateCode: string,
  fetchFn: typeof fetch = fetch,
): Promise<NppesIndividualRecord[]> {
  const upperState = stateCode.toUpperCase();
  const records: NppesIndividualRecord[] = [];
  const seen = new Set<string>();

  for (const desc of TAXONOMY_DESCRIPTIONS) {
    let skip = 0;
    while (true) {
      const url = new URL(NPI_API_BASE);
      url.searchParams.set('version', '2.1');
      url.searchParams.set('enumeration_type', 'NPI-1');
      url.searchParams.set('taxonomy_description', desc);
      url.searchParams.set('state', upperState);
      url.searchParams.set('limit', String(NPI_PAGE_SIZE));
      url.searchParams.set('skip', String(skip));

      const resp = await fetchFn(url.toString());
      if (!resp.ok) {
        throw new Error(`NPI API error: ${resp.status} ${resp.statusText}`);
      }
      const data = (await resp.json()) as NpiApiResponse;

      for (const r of data.results) {
        if (seen.has(r.number)) continue;
        seen.add(r.number);

        if (r.enumeration_type !== 'NPI-1') continue;
        if (r.basic?.status && r.basic.status !== 'A') continue;

        const addr = pickLocationAddress(r.addresses);
        if (!addr?.address_1 || !addr.city || !addr.state) continue;

        const taxonomyCodes = (r.taxonomies ?? [])
          .map((t) => t.code ?? '')
          .filter(Boolean);

        records.push({
          npi: r.number,
          enumerationType: 'NPI-1',
          state: addr.state.toUpperCase(),
          firstName: r.basic?.first_name?.trim() ?? '',
          lastName: r.basic?.last_name?.trim() ?? '',
          credential: r.basic?.credential?.trim() || null,
          taxonomyCodes,
          practiceName: r.basic?.organization_name?.trim() || null,
          practiceStreet: addr.address_1.trim(),
          practiceCity: addr.city.trim(),
          practiceState: addr.state.toUpperCase(),
          practiceZip: normalizeZip(addr.postal_code),
          enumerationYear: parseEnumerationYear(r.basic?.enumeration_date),
        });
      }

      if (data.results.length < NPI_PAGE_SIZE) break;
      skip += NPI_PAGE_SIZE;
      if (skip >= 1200) break; // NPI API hard cap
    }
  }

  return records;
}

// ============================================================================
// Top-level orchestrator (network)
// ============================================================================

export interface FetchPhysiciansOptions {
  stateCode: string;
  medicarePufPath?: string;
  doctorsCliniciansPath?: string;
  cmsDataYear?: number;
  fetchFn?: typeof fetch;
}

export async function fetchPhysiciansGeoJson(
  options: FetchPhysiciansOptions,
): Promise<FeatureCollection<Point, PhysicianFeatureProperties>> {
  const fetchFn = options.fetchFn ?? fetch;
  const stateCode = options.stateCode.toUpperCase();

  const raw = await fetchNppesPhysicians(stateCode, fetchFn);
  console.log(`  Fetched ${raw.length} raw NPPES NPI-1 records`);

  const physicians = filterGeriatricPhysicians(raw, stateCode);
  console.log(`  Filtered to ${physicians.length} geriatric physicians`);

  const npiSet = new Set(physicians.map((p) => p.npi));
  const medicareMap =
    options.medicarePufPath && existsSync(options.medicarePufPath)
      ? await streamMedicarePufCsv(options.medicarePufPath, npiSet)
      : new Map<string, MedicareBenes>();
  const careMap =
    options.doctorsCliniciansPath && existsSync(options.doctorsCliniciansPath)
      ? await streamDoctorsCliniciansCsv(options.doctorsCliniciansPath, npiSet)
      : new Map<string, DoctorsClinicianRow>();
  console.log(
    `  CMS join: ${medicareMap.size} bene rows, ${careMap.size} care-compare rows`,
  );

  const joined: JoinedPhysician[] = [];
  let geocoded = 0;
  let failed = 0;
  for (const record of physicians) {
    const coords = await geocodeWithFallback(
      record.practiceStreet,
      record.practiceCity,
      record.practiceState,
      record.practiceZip,
      fetchFn,
    );
    if (!coords) {
      failed++;
      continue;
    }
    geocoded++;
    joined.push({
      record,
      coords,
      benes: medicareMap.get(record.npi) ?? null,
      carecompare: careMap.get(record.npi) ?? null,
    });
  }
  console.log(`  Geocoded ${geocoded}, failed ${failed}`);

  let cmsDataYear = options.cmsDataYear ?? 0;
  if (!cmsDataYear) {
    for (const v of medicareMap.values()) {
      if (v.year > cmsDataYear) cmsDataYear = v.year;
    }
  }

  return buildPhysicianGeoJson(joined, cmsDataYear);
}

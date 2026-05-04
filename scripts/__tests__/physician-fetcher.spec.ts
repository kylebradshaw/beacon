import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  filterGeriatricPhysicians,
  parseMedicarePufCsv,
  parseDoctorsCliniciansCsv,
  streamMedicarePufCsv,
  streamDoctorsCliniciansCsv,
  geocodeWithFallback,
  buildPhysicianFeature,
  buildPhysicianGeoJson,
  GERIATRIC_TAXONOMY_CODES,
  isGeriatricTaxonomy,
} from '../physician-fetcher';
import type {
  NppesIndividualRecord,
  PhysicianRecord,
  JoinedPhysician,
} from '../physician-fetcher';

function makeNppes(over: Partial<NppesIndividualRecord> = {}): NppesIndividualRecord {
  return {
    npi: '1234567890',
    enumerationType: 'NPI-1',
    state: 'MA',
    firstName: 'Jane',
    lastName: 'Doe',
    credential: 'MD',
    taxonomyCodes: ['207QG0300X'],
    practiceName: 'Acme Geriatrics',
    practiceStreet: '1 Main St',
    practiceCity: 'Boston',
    practiceState: 'MA',
    practiceZip: '02101',
    enumerationYear: 2010,
    ...over,
  };
}

function makePhysician(over: Partial<PhysicianRecord> = {}): PhysicianRecord {
  return {
    npi: '1234567890',
    name: 'Jane Doe, MD',
    taxonomy: '207QG0300X',
    practiceName: 'Acme Geriatrics',
    practiceStreet: '1 Main St',
    practiceCity: 'Boston',
    practiceState: 'MA',
    practiceZip: '02101',
    enumerationYear: 2010,
    ...over,
  };
}

describe('isGeriatricTaxonomy', () => {
  it('accepts the three target codes', () => {
    expect(isGeriatricTaxonomy('207QG0300X')).toBe(true);
    expect(isGeriatricTaxonomy('363LG0600X')).toBe(true);
    expect(isGeriatricTaxonomy('364SG0600X')).toBe(true);
  });

  it('rejects internal-medicine geriatrics (excluded per PRD)', () => {
    expect(isGeriatricTaxonomy('207RG0300X')).toBe(false);
  });

  it('rejects unrelated codes', () => {
    expect(isGeriatricTaxonomy('208000000X')).toBe(false);
    expect(isGeriatricTaxonomy('')).toBe(false);
  });
});

describe('filterGeriatricPhysicians', () => {
  it('keeps NPI-1 records with a target taxonomy in target state', () => {
    const rows = [
      makeNppes(),
      makeNppes({ npi: '2', taxonomyCodes: ['363LG0600X'] }),
      makeNppes({ npi: '3', taxonomyCodes: ['364SG0600X'] }),
    ];
    const result = filterGeriatricPhysicians(rows, 'MA');
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.taxonomy)).toEqual([
      '207QG0300X',
      '363LG0600X',
      '364SG0600X',
    ]);
  });

  it('drops NPI-2 organizations even when taxonomy matches', () => {
    const rows = [makeNppes({ enumerationType: 'NPI-2' })];
    expect(filterGeriatricPhysicians(rows, 'MA')).toHaveLength(0);
  });

  it('drops records whose state does not match', () => {
    const rows = [makeNppes({ state: 'NY' })];
    expect(filterGeriatricPhysicians(rows, 'MA')).toHaveLength(0);
  });

  it('drops records without any geriatric taxonomy', () => {
    const rows = [makeNppes({ taxonomyCodes: ['207RG0300X', '208D00000X'] })];
    expect(filterGeriatricPhysicians(rows, 'MA')).toHaveLength(0);
  });

  it('selects the first matching geriatric taxonomy when multiple are present', () => {
    const rows = [
      makeNppes({
        taxonomyCodes: ['208D00000X', '363LG0600X', '207QG0300X'],
      }),
    ];
    const result = filterGeriatricPhysicians(rows, 'MA');
    expect(result[0].taxonomy).toBe('363LG0600X');
  });

  it('formats display name with credential when present', () => {
    const rows = [
      makeNppes({ firstName: 'Sam', lastName: 'Smith', credential: 'NP' }),
    ];
    expect(filterGeriatricPhysicians(rows, 'MA')[0].name).toBe('Sam Smith, NP');
  });

  it('omits credential cleanly when missing', () => {
    const rows = [
      makeNppes({ firstName: 'Sam', lastName: 'Smith', credential: null }),
    ];
    expect(filterGeriatricPhysicians(rows, 'MA')[0].name).toBe('Sam Smith');
  });

  it('is case-insensitive on state filter', () => {
    expect(filterGeriatricPhysicians([makeNppes()], 'ma')).toHaveLength(1);
  });
});

describe('parseMedicarePufCsv', () => {
  it('parses ordinary bene counts', () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1234567890,150,2022',
      '2222222222,87,2022',
    ].join('\n');
    const result = parseMedicarePufCsv(csv);
    expect(result.size).toBe(2);
    expect(result.get('1234567890')).toEqual({
      npi: '1234567890',
      totBenes: 150,
      suppressed: false,
      year: 2022,
    });
    expect(result.get('2222222222')?.totBenes).toBe(87);
  });

  it('honors small-cell suppression for cells of 1-10', () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1111111111,5,2022',
      '2222222222,10,2022',
      '3333333333,11,2022',
    ].join('\n');
    const result = parseMedicarePufCsv(csv);
    expect(result.get('1111111111')).toEqual({
      npi: '1111111111',
      totBenes: null,
      suppressed: true,
      year: 2022,
    });
    expect(result.get('2222222222')?.suppressed).toBe(true);
    expect(result.get('2222222222')?.totBenes).toBeNull();
    expect(result.get('3333333333')?.totBenes).toBe(11);
    expect(result.get('3333333333')?.suppressed).toBe(false);
  });

  it('treats "*" cell as suppressed', () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1111111111,*,2022',
    ].join('\n');
    const result = parseMedicarePufCsv(csv);
    expect(result.get('1111111111')).toEqual({
      npi: '1111111111',
      totBenes: null,
      suppressed: true,
      year: 2022,
    });
  });

  it('keeps the most recent year per NPI', () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1111111111,80,2020',
      '1111111111,150,2022',
      '1111111111,120,2021',
    ].join('\n');
    const result = parseMedicarePufCsv(csv);
    expect(result.size).toBe(1);
    expect(result.get('1111111111')).toEqual({
      npi: '1111111111',
      totBenes: 150,
      suppressed: false,
      year: 2022,
    });
  });

  it('filters by NPI set when provided', () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1111111111,150,2022',
      '2222222222,80,2022',
    ].join('\n');
    const result = parseMedicarePufCsv(csv, new Set(['2222222222']));
    expect(result.size).toBe(1);
    expect(result.get('2222222222')?.totBenes).toBe(80);
  });

  it('throws if required column is missing', () => {
    const csv = ['Rndrng_NPI,Year', '1111111111,2022'].join('\n');
    expect(() => parseMedicarePufCsv(csv)).toThrow(/Tot_Benes/);
  });
});

describe('parseDoctorsCliniciansCsv', () => {
  it('parses graduation year and accepting-new flag', () => {
    const csv = [
      'NPI,Grd_yr,accepting_new_patients',
      '1234567890,2002,Y',
      '2222222222,1985,N',
    ].join('\n');
    const result = parseDoctorsCliniciansCsv(csv);
    expect(result.get('1234567890')).toEqual({
      npi: '1234567890',
      acceptingNewMedicare: true,
      graduationYear: 2002,
    });
    expect(result.get('2222222222')).toEqual({
      npi: '2222222222',
      acceptingNewMedicare: false,
      graduationYear: 1985,
    });
  });

  it('extracts year from full-date graduation field', () => {
    const csv = [
      'NPI,Med_sch_grad_dt,accepting_new_patients',
      '1234567890,1995-06-15,Y',
    ].join('\n');
    const result = parseDoctorsCliniciansCsv(csv);
    expect(result.get('1234567890')?.graduationYear).toBe(1995);
  });

  it('returns null for unrecognized accept values', () => {
    const csv = [
      'NPI,Grd_yr,accepting_new_patients',
      '1234567890,2002,maybe',
    ].join('\n');
    expect(
      parseDoctorsCliniciansCsv(csv).get('1234567890')?.acceptingNewMedicare,
    ).toBeNull();
  });

  it('collapses multi-row NPIs by taking first non-null fields', () => {
    const csv = [
      'NPI,Grd_yr,accepting_new_patients',
      '1234567890,,',
      '1234567890,2002,Y',
    ].join('\n');
    const row = parseDoctorsCliniciansCsv(csv).get('1234567890');
    expect(row?.graduationYear).toBe(2002);
    expect(row?.acceptingNewMedicare).toBe(true);
  });

  it('throws if NPI column is missing', () => {
    expect(() => parseDoctorsCliniciansCsv('Grd_yr\n2002')).toThrow(/NPI/);
  });

  it('returns empty map for empty CSV', () => {
    expect(parseDoctorsCliniciansCsv('').size).toBe(0);
  });
});

// ============================================================================
// Streaming variants — same logic, but read from disk for files that exceed
// Node's max string length. Behavior must match the in-memory parsers.
// ============================================================================

describe('streamMedicarePufCsv', () => {
  const tmpDirs: string[] = [];
  afterEach(() => {
    while (tmpDirs.length) {
      rmSync(tmpDirs.pop()!, { recursive: true, force: true });
    }
  });

  function writeCsv(contents: string): string {
    const dir = mkdtempSync(join(tmpdir(), 'beacon-stream-puf-'));
    tmpDirs.push(dir);
    const path = join(dir, 'puf.csv');
    writeFileSync(path, contents);
    return path;
  }

  it('parses ordinary bene counts from a stream', async () => {
    const path = writeCsv(
      [
        'Rndrng_NPI,Tot_Benes,Year',
        '1234567890,150,2022',
        '2222222222,87,2022',
      ].join('\n'),
    );
    const result = await streamMedicarePufCsv(path);
    expect(result.size).toBe(2);
    expect(result.get('1234567890')).toEqual({
      npi: '1234567890',
      totBenes: 150,
      suppressed: false,
      year: 2022,
    });
    expect(result.get('2222222222')?.totBenes).toBe(87);
  });

  it('honors small-cell suppression for cells of 1-10 and "*"', async () => {
    const path = writeCsv(
      [
        'Rndrng_NPI,Tot_Benes,Year',
        '1111111111,5,2022',
        '2222222222,10,2022',
        '3333333333,11,2022',
        '4444444444,*,2022',
      ].join('\n'),
    );
    const result = await streamMedicarePufCsv(path);
    expect(result.get('1111111111')?.suppressed).toBe(true);
    expect(result.get('1111111111')?.totBenes).toBeNull();
    expect(result.get('2222222222')?.suppressed).toBe(true);
    expect(result.get('3333333333')?.totBenes).toBe(11);
    expect(result.get('3333333333')?.suppressed).toBe(false);
    expect(result.get('4444444444')).toEqual({
      npi: '4444444444',
      totBenes: null,
      suppressed: true,
      year: 2022,
    });
  });

  it('keeps the most recent year per NPI across rows', async () => {
    const path = writeCsv(
      [
        'Rndrng_NPI,Tot_Benes,Year',
        '1111111111,80,2020',
        '1111111111,150,2022',
        '1111111111,120,2021',
      ].join('\n'),
    );
    const result = await streamMedicarePufCsv(path);
    expect(result.size).toBe(1);
    expect(result.get('1111111111')).toEqual({
      npi: '1111111111',
      totBenes: 150,
      suppressed: false,
      year: 2022,
    });
  });

  it('filters by NPI set when provided (the hot-path use case)', async () => {
    const path = writeCsv(
      [
        'Rndrng_NPI,Tot_Benes,Year',
        '1111111111,150,2022',
        '2222222222,80,2022',
        '3333333333,200,2022',
      ].join('\n'),
    );
    const result = await streamMedicarePufCsv(
      path,
      new Set(['2222222222', '3333333333']),
    );
    expect(result.size).toBe(2);
    expect(result.has('1111111111')).toBe(false);
    expect(result.get('2222222222')?.totBenes).toBe(80);
    expect(result.get('3333333333')?.totBenes).toBe(200);
  });

  it('throws when required columns are missing', async () => {
    const path = writeCsv(['Rndrng_NPI,Year', '1111111111,2022'].join('\n'));
    await expect(streamMedicarePufCsv(path)).rejects.toThrow(/Tot_Benes/);
  });

  it('tolerates CRLF line endings', async () => {
    const path = writeCsv(
      'Rndrng_NPI,Tot_Benes,Year\r\n1111111111,150,2022\r\n',
    );
    const result = await streamMedicarePufCsv(path);
    expect(result.get('1111111111')?.totBenes).toBe(150);
  });

  it('matches parseMedicarePufCsv on the same input', async () => {
    const csv = [
      'Rndrng_NPI,Tot_Benes,Year',
      '1111111111,150,2022',
      '2222222222,*,2022',
      '3333333333,7,2022',
      '4444444444,11,2021',
      '4444444444,9,2022', // most-recent year wins; 9 → suppressed
    ].join('\n');
    const path = writeCsv(csv);
    const streamed = await streamMedicarePufCsv(path);
    const parsed = parseMedicarePufCsv(csv);
    expect([...streamed.entries()].sort()).toEqual(
      [...parsed.entries()].sort(),
    );
  });
});

describe('streamDoctorsCliniciansCsv', () => {
  const tmpDirs: string[] = [];
  afterEach(() => {
    while (tmpDirs.length) {
      rmSync(tmpDirs.pop()!, { recursive: true, force: true });
    }
  });

  function writeCsv(contents: string): string {
    const dir = mkdtempSync(join(tmpdir(), 'beacon-stream-care-'));
    tmpDirs.push(dir);
    const path = join(dir, 'care.csv');
    writeFileSync(path, contents);
    return path;
  }

  it('parses graduation year and accepting-new flag from a stream', async () => {
    const path = writeCsv(
      [
        'NPI,Grd_yr,accepting_new_patients',
        '1234567890,2002,Y',
        '2222222222,1985,N',
      ].join('\n'),
    );
    const result = await streamDoctorsCliniciansCsv(path);
    expect(result.get('1234567890')).toEqual({
      npi: '1234567890',
      acceptingNewMedicare: true,
      graduationYear: 2002,
    });
    expect(result.get('2222222222')).toEqual({
      npi: '2222222222',
      acceptingNewMedicare: false,
      graduationYear: 1985,
    });
  });

  it('honors aliased headers (Med_sch_grad_dt, Accpt_New_Mdcr_Pts)', async () => {
    const path = writeCsv(
      [
        'NPI,Med_sch_grad_dt,Accpt_New_Mdcr_Pts',
        '1234567890,1995-06-15,Y',
      ].join('\n'),
    );
    const result = await streamDoctorsCliniciansCsv(path);
    expect(result.get('1234567890')).toEqual({
      npi: '1234567890',
      acceptingNewMedicare: true,
      graduationYear: 1995,
    });
  });

  it('collapses multi-row NPIs by taking first non-null fields', async () => {
    const path = writeCsv(
      [
        'NPI,Grd_yr,accepting_new_patients',
        '1234567890,,',
        '1234567890,2002,Y',
      ].join('\n'),
    );
    const row = (await streamDoctorsCliniciansCsv(path)).get('1234567890');
    expect(row?.graduationYear).toBe(2002);
    expect(row?.acceptingNewMedicare).toBe(true);
  });

  it('filters by NPI set when provided', async () => {
    const path = writeCsv(
      [
        'NPI,Grd_yr,accepting_new_patients',
        '1111111111,2010,Y',
        '2222222222,2005,N',
      ].join('\n'),
    );
    const result = await streamDoctorsCliniciansCsv(
      path,
      new Set(['2222222222']),
    );
    expect(result.size).toBe(1);
    expect(result.get('2222222222')?.graduationYear).toBe(2005);
  });

  it('throws when NPI column is missing', async () => {
    const path = writeCsv('Grd_yr\n2002');
    await expect(streamDoctorsCliniciansCsv(path)).rejects.toThrow(/NPI/);
  });

  it('matches parseDoctorsCliniciansCsv on the same input', async () => {
    const csv = [
      'NPI,Grd_yr,accepting_new_patients',
      '1234567890,2002,Y',
      '2222222222,1985,N',
      '3333333333,,maybe',
      '1234567890,,', // duplicate, no new info — first row wins
    ].join('\n');
    const path = writeCsv(csv);
    const streamed = await streamDoctorsCliniciansCsv(path);
    const parsed = parseDoctorsCliniciansCsv(csv);
    expect([...streamed.entries()].sort()).toEqual(
      [...parsed.entries()].sort(),
    );
  });
});

describe('geocodeWithFallback', () => {
  it('returns Census coords when census responds', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('geocoding.geo.census.gov')) {
        return {
          ok: true,
          json: async () => ({
            result: {
              addressMatches: [{ coordinates: { x: -71.05, y: 42.36 } }],
            },
          }),
        };
      }
      throw new Error(`unexpected url: ${url}`);
    });

    const result = await geocodeWithFallback(
      '1 Main St',
      'Boston',
      'MA',
      '02101',
      mockFetch as unknown as typeof fetch,
    );
    expect(result).toEqual({ lat: 42.36, lng: -71.05 });
    // Only census was called
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to Nominatim when census returns no match', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('geocoding.geo.census.gov')) {
        return {
          ok: true,
          json: async () => ({ result: { addressMatches: [] } }),
        };
      }
      if (url.includes('nominatim.openstreetmap.org')) {
        return {
          ok: true,
          json: async () => [{ lat: '42.40', lon: '-71.10' }],
        };
      }
      throw new Error(`unexpected url: ${url}`);
    });

    const result = await geocodeWithFallback(
      '1 Main St',
      'Boston',
      'MA',
      '02101',
      mockFetch as unknown as typeof fetch,
    );
    expect(result).toEqual({ lat: 42.4, lng: -71.1 });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('returns null when both providers miss', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('geocoding.geo.census.gov')) {
        return {
          ok: true,
          json: async () => ({ result: { addressMatches: [] } }),
        };
      }
      if (url.includes('nominatim.openstreetmap.org')) {
        return {
          ok: true,
          json: async () => [],
        };
      }
      throw new Error(`unexpected url: ${url}`);
    });

    const result = await geocodeWithFallback(
      'Nowhere',
      'Faketown',
      'MA',
      '00000',
      mockFetch as unknown as typeof fetch,
    );
    expect(result).toBeNull();
  });
});

describe('buildPhysicianFeature', () => {
  it('produces a Point feature with the schema documented in the plan', () => {
    const joined: JoinedPhysician = {
      record: makePhysician(),
      coords: { lat: 42.36, lng: -71.05 },
      benes: { npi: '1234567890', totBenes: 150, suppressed: false, year: 2022 },
      carecompare: {
        npi: '1234567890',
        acceptingNewMedicare: true,
        graduationYear: 2001,
      },
    };
    const feature = buildPhysicianFeature(joined, 2022);
    expect(feature.type).toBe('Feature');
    expect(feature.geometry).toEqual({
      type: 'Point',
      coordinates: [-71.05, 42.36],
    });
    expect(feature.properties).toEqual({
      npi: '1234567890',
      name: 'Jane Doe, MD',
      taxonomy: '207QG0300X',
      practiceName: 'Acme Geriatrics',
      practiceAddress: '1 Main St, Boston',
      medicareBenes: 150,
      medicareSuppressed: false,
      acceptingNewMedicare: true,
      graduationYear: 2001,
      cmsDataYear: 2022,
    });
  });

  it('marks suppressed when bene cell was 1-10', () => {
    const joined: JoinedPhysician = {
      record: makePhysician(),
      coords: { lat: 42, lng: -71 },
      benes: { npi: '1234567890', totBenes: null, suppressed: true, year: 2022 },
      carecompare: null,
    };
    const props = buildPhysicianFeature(joined, 2022).properties;
    expect(props.medicareBenes).toBeNull();
    expect(props.medicareSuppressed).toBe(true);
  });

  it('falls back to NPPES enumeration year when Care Compare grad year is null', () => {
    const joined: JoinedPhysician = {
      record: makePhysician({ enumerationYear: 2008 }),
      coords: { lat: 42, lng: -71 },
      benes: null,
      carecompare: null,
    };
    expect(buildPhysicianFeature(joined, 2022).properties.graduationYear).toBe(
      2008,
    );
  });

  it('null-fills benes/accepting/grad when joins are absent (never undefined or 0)', () => {
    const joined: JoinedPhysician = {
      record: makePhysician({ enumerationYear: null }),
      coords: { lat: 42, lng: -71 },
      benes: null,
      carecompare: null,
    };
    const props = buildPhysicianFeature(joined, 2022).properties;
    expect(props.medicareBenes).toBeNull();
    expect(props.medicareSuppressed).toBe(false);
    expect(props.acceptingNewMedicare).toBeNull();
    expect(props.graduationYear).toBeNull();
  });
});

// ============================================================================
// GOLDEN-FILE TEST: 5 NPPES + 5 Medicare PUF + 5 Care Compare → fixed GeoJSON
// ============================================================================

describe('buildPhysicianGeoJson — golden file', () => {
  const NPPES_FIXTURE: NppesIndividualRecord[] = [
    {
      npi: '1000000001',
      enumerationType: 'NPI-1',
      state: 'MA',
      firstName: 'Alice',
      lastName: 'Allen',
      credential: 'MD',
      taxonomyCodes: ['207QG0300X'],
      practiceName: 'Allen Geriatrics PC',
      practiceStreet: '10 Allen St',
      practiceCity: 'Waltham',
      practiceState: 'MA',
      practiceZip: '02451',
      enumerationYear: 2007,
    },
    {
      npi: '1000000002',
      enumerationType: 'NPI-1',
      state: 'MA',
      firstName: 'Ben',
      lastName: 'Brown',
      credential: 'NP',
      taxonomyCodes: ['363LG0600X'],
      practiceName: null,
      practiceStreet: '20 Brown Ave',
      practiceCity: 'Boston',
      practiceState: 'MA',
      practiceZip: '02101',
      enumerationYear: 2015,
    },
    {
      npi: '1000000003',
      enumerationType: 'NPI-1',
      state: 'MA',
      firstName: 'Carol',
      lastName: 'Chen',
      credential: 'CNS',
      taxonomyCodes: ['364SG0600X'],
      practiceName: 'Chen Care Group',
      practiceStreet: '30 Chen Way',
      practiceCity: 'Cambridge',
      practiceState: 'MA',
      practiceZip: '02139',
      enumerationYear: 2012,
    },
    {
      npi: '1000000004',
      enumerationType: 'NPI-1',
      state: 'MA',
      firstName: 'David',
      lastName: 'Diaz',
      credential: 'MD',
      taxonomyCodes: ['207QG0300X'],
      practiceName: null,
      practiceStreet: '40 Diaz Rd',
      practiceCity: 'Worcester',
      practiceState: 'MA',
      practiceZip: '01601',
      enumerationYear: 2003,
    },
    {
      npi: '1000000005',
      enumerationType: 'NPI-1',
      state: 'MA',
      firstName: 'Eva',
      lastName: 'Evans',
      credential: 'MD',
      taxonomyCodes: ['207QG0300X'],
      practiceName: 'Evans Family Medicine',
      practiceStreet: '50 Evans Pl',
      practiceCity: 'Lowell',
      practiceState: 'MA',
      practiceZip: '01851',
      enumerationYear: 2018,
    },
  ];

  const MEDICARE_CSV = [
    'Rndrng_NPI,Tot_Benes,Year',
    '1000000001,250,2022',     // ordinary
    '1000000002,*,2022',       // suppressed (asterisk)
    '1000000003,7,2022',       // suppressed (1-10)
    '1000000004,11,2022',      // boundary — not suppressed
    // 1000000005 — not present in PUF (missing join)
  ].join('\n');

  const CARE_CSV = [
    'NPI,Grd_yr,accepting_new_patients',
    '1000000001,1998,Y',
    '1000000002,2010,N',
    '1000000003,2008,Y',
    '1000000004,2002,',        // accepting unknown
    '1000000005,,Y',           // grad year unknown
  ].join('\n');

  const FIXED_COORDS = new Map<string, { lat: number; lng: number }>([
    ['1000000001', { lat: 42.3765, lng: -71.2356 }],
    ['1000000002', { lat: 42.3601, lng: -71.0589 }],
    ['1000000003', { lat: 42.3736, lng: -71.1097 }],
    ['1000000004', { lat: 42.2626, lng: -71.8023 }],
    ['1000000005', { lat: 42.6334, lng: -71.3162 }],
  ]);

  it('produces the documented schema for joined records', () => {
    const physicians = filterGeriatricPhysicians(NPPES_FIXTURE, 'MA');
    expect(physicians).toHaveLength(5);

    const npiSet = new Set(physicians.map((p) => p.npi));
    const medicareMap = parseMedicarePufCsv(MEDICARE_CSV, npiSet);
    const careMap = parseDoctorsCliniciansCsv(CARE_CSV, npiSet);

    const joined: JoinedPhysician[] = physicians.map((record) => ({
      record,
      coords: FIXED_COORDS.get(record.npi)!,
      benes: medicareMap.get(record.npi) ?? null,
      carecompare: careMap.get(record.npi) ?? null,
    }));

    const collection = buildPhysicianGeoJson(joined, 2022);

    expect(collection).toEqual(EXPECTED_GOLDEN);
  });
});

// Checked-in expected output. If CMS source schemas drift and you intentionally
// change the build, regenerate this and review the diff.
const EXPECTED_GOLDEN = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        npi: '1000000001',
        name: 'Alice Allen, MD',
        taxonomy: '207QG0300X',
        practiceName: 'Allen Geriatrics PC',
        practiceAddress: '10 Allen St, Waltham',
        medicareBenes: 250,
        medicareSuppressed: false,
        acceptingNewMedicare: true,
        graduationYear: 1998,
        cmsDataYear: 2022,
      },
      geometry: { type: 'Point', coordinates: [-71.2356, 42.3765] },
    },
    {
      type: 'Feature',
      properties: {
        npi: '1000000002',
        name: 'Ben Brown, NP',
        taxonomy: '363LG0600X',
        practiceName: null,
        practiceAddress: '20 Brown Ave, Boston',
        medicareBenes: null,
        medicareSuppressed: true,
        acceptingNewMedicare: false,
        graduationYear: 2010,
        cmsDataYear: 2022,
      },
      geometry: { type: 'Point', coordinates: [-71.0589, 42.3601] },
    },
    {
      type: 'Feature',
      properties: {
        npi: '1000000003',
        name: 'Carol Chen, CNS',
        taxonomy: '364SG0600X',
        practiceName: 'Chen Care Group',
        practiceAddress: '30 Chen Way, Cambridge',
        medicareBenes: null,
        medicareSuppressed: true,
        acceptingNewMedicare: true,
        graduationYear: 2008,
        cmsDataYear: 2022,
      },
      geometry: { type: 'Point', coordinates: [-71.1097, 42.3736] },
    },
    {
      type: 'Feature',
      properties: {
        npi: '1000000004',
        name: 'David Diaz, MD',
        taxonomy: '207QG0300X',
        practiceName: null,
        practiceAddress: '40 Diaz Rd, Worcester',
        medicareBenes: 11,
        medicareSuppressed: false,
        acceptingNewMedicare: null,
        graduationYear: 2002,
        cmsDataYear: 2022,
      },
      geometry: { type: 'Point', coordinates: [-71.8023, 42.2626] },
    },
    {
      type: 'Feature',
      properties: {
        npi: '1000000005',
        name: 'Eva Evans, MD',
        taxonomy: '207QG0300X',
        practiceName: 'Evans Family Medicine',
        practiceAddress: '50 Evans Pl, Lowell',
        medicareBenes: null,
        medicareSuppressed: false,
        acceptingNewMedicare: true,
        graduationYear: 2018, // grad year null in CMS → falls back to NPPES enumeration year
        cmsDataYear: 2022,
      },
      geometry: { type: 'Point', coordinates: [-71.3162, 42.6334] },
    },
  ],
};

describe('GERIATRIC_TAXONOMY_CODES', () => {
  it('contains exactly the three codes in the PRD scope', () => {
    expect([...GERIATRIC_TAXONOMY_CODES]).toEqual([
      '207QG0300X',
      '363LG0600X',
      '364SG0600X',
    ]);
  });
});

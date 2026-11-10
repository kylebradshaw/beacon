import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { runFacilityAdapter, type FacilityFetchContext } from '../facility-fetcher-adapter';
import { STATE_REGISTRY } from '../state-registry';
import type { StateEntry } from '../state-registry';
import type { FacilityData } from '../types';

type DataRow = (string | number | null)[];

const DPH_BANNER_AND_HEADER: DataRow[] = [
  ['The Commonwealth of Massachusetts'],
  [], [], [], [], [], [], [],
  ['Type of', 'DPH Facility', null, null, null, null, null, 'Bed Count', 'Adult Day Health'],
  [
    'Facility', 'ID Number', 'Name of Facility', 'Street', 'City/Town', 'Zip Code',
    'Telephone', '(if applicable)', 'Capacity (if applicable)',
  ],
];

function makeDphBuffer(dataRows: DataRow[]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([...DPH_BANNER_AND_HEADER, ...dataRows]);
  XLSX.utils.book_append_sheet(wb, ws, 'operatingstatus');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

const DPH_ROW: DataRow = [
  'Adult Day Health', 'DALP', 'GOLDEN WAY ADH', '107 BEAR HILL RD', 'WALTHAM', '02451',
  '(781)555-0100', 'Not Applicable', '60',
];

interface MockFetchOptions {
  npiResults?: { count?: number; failWith?: string };
  geocodeFailUrls?: string[];
}

function makeMockFetch(opts: MockFetchOptions = {}): typeof fetch {
  const npiCount = opts.npiResults?.count ?? 1;
  const npiFailWith = opts.npiResults?.failWith;

  return (async (url: string | URL | Request): Promise<Response> => {
    const u = typeof url === 'string' ? url : url instanceof URL ? url.toString() : url.url;

    if (u.includes('npiregistry.cms.hhs.gov')) {
      if (npiFailWith) {
        return new Response(npiFailWith, { status: 500, statusText: 'Internal Error' });
      }
      const results = Array.from({ length: npiCount }, (_, i) => ({
        number: `1234567${String(i).padStart(3, '0')}`,
        enumeration_type: 'NPI-2',
        basic: { organization_name: `Mock Provider ${i + 1}`, status: 'A' },
        addresses: [
          {
            address_purpose: 'LOCATION',
            address_1: `${100 + i} Mock St`,
            city: 'Boston',
            state: 'MA',
            postal_code: '02101',
          },
        ],
      }));
      return new Response(
        JSON.stringify({ result_count: results.length, results }),
        { status: 200 },
      );
    }

    if (u.includes('geocoding.geo.census.gov')) {
      if (opts.geocodeFailUrls?.some((s) => u.includes(s))) {
        return new Response(JSON.stringify({ result: { addressMatches: [] } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          result: {
            addressMatches: [{ coordinates: { x: -71.0589, y: 42.3601 } }],
          },
        }),
        { status: 200 },
      );
    }

    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

const FIXED_NOW = () => new Date('2026-05-07T12:00:00.000Z');

function maEntry(): StateEntry {
  return STATE_REGISTRY.ma;
}

function tnEntry(): StateEntry {
  return STATE_REGISTRY.tn;
}

function adapterEntry(adapter: 'download' | 'scrape' | 'manual' | 'npiOnly'): StateEntry {
  return { ...STATE_REGISTRY.ca, adapter };
}

function asContext(opts: Partial<FacilityFetchContext> = {}): FacilityFetchContext {
  return { fetchFn: makeMockFetch(), now: FIXED_NOW, ...opts };
}

const FACILITY_FIELDS: ReadonlyArray<keyof FacilityData> = [
  'name',
  'address',
  'city',
  'state',
  'zip',
  'capacity',
  'lat',
  'lng',
  'source',
  'serviceType',
];

function expectNormalizedShape(facilities: FacilityData[]): void {
  for (const f of facilities) {
    for (const k of FACILITY_FIELDS) expect(f[k]).toBeDefined();
    expect(typeof f.lat).toBe('number');
    expect(typeof f.lng).toBe('number');
  }
}

describe('runFacilityAdapter — contract', () => {
  it('every adapter returns the same FacilityFetchResult shape', async () => {
    const dph = makeDphBuffer([DPH_ROW]);
    const manualCsv = 'name,address,city,state,zip,capacity\nManual ADC,1 Main St,Sacramento,CA,95814,40\n';

    const adapters: Array<'download' | 'scrape' | 'manual' | 'npiOnly'> = [
      'download',
      'scrape',
      'manual',
      'npiOnly',
    ];

    for (const a of adapters) {
      const result = await runFacilityAdapter(adapterEntry(a), asContext({
        dphExcel: a === 'download' ? dph : null,
        manualCsvText: a === 'manual' ? manualCsv : null,
      }));

      expect(result).toHaveProperty('facilities');
      expect(result).toHaveProperty('dataQuality');
      expect(Array.isArray(result.facilities)).toBe(true);
      expect(result.dataQuality).toHaveProperty('state');
      expect(result.dataQuality).toHaveProperty('adapter', a);
      expect(result.dataQuality).toHaveProperty('tier');
      expect(result.dataQuality).toHaveProperty('sources');
      expect(result.dataQuality).toHaveProperty('lastRefresh');
      expect(result.dataQuality).toHaveProperty('warnings');
      expectNormalizedShape(result.facilities);
    }
  });
});

describe('runFacilityAdapter — download (MA flow)', () => {
  it('returns full tier when DPH excel + NPI both succeed', async () => {
    const result = await runFacilityAdapter(maEntry(), asContext({
      dphExcel: makeDphBuffer([DPH_ROW]),
    }));

    expect(result.dataQuality.tier).toBe('full');
    expect(result.dataQuality.adapter).toBe('download');
    expect(result.dataQuality.state).toBe('ma');
    const dphSrc = result.dataQuality.sources.find((s) => s.kind === 'dph');
    const npiSrc = result.dataQuality.sources.find((s) => s.kind === 'npi');
    expect(dphSrc?.ok).toBe(true);
    expect(npiSrc?.ok).toBe(true);
    expect(dphSrc!.count).toBeGreaterThanOrEqual(1);
    expect(npiSrc!.count).toBeGreaterThanOrEqual(1);
  });

  it('returns partial tier when DPH excel is missing but NPI succeeds', async () => {
    const result = await runFacilityAdapter(maEntry(), asContext({
      dphExcel: null,
    }));

    expect(result.dataQuality.tier).toBe('partial');
    const dphSrc = result.dataQuality.sources.find((s) => s.kind === 'dph');
    expect(dphSrc?.ok).toBe(false);
    expect(dphSrc?.note).toMatch(/not provided/i);
    expect(result.dataQuality.warnings.some((w) => w.startsWith('dph:'))).toBe(true);
  });

  it('returns unavailable when both DPH and NPI fail', async () => {
    const result = await runFacilityAdapter(maEntry(), asContext({
      dphExcel: null,
      fetchFn: makeMockFetch({ npiResults: { failWith: 'boom' } }),
    }));

    expect(result.dataQuality.tier).toBe('unavailable');
    const npiSrc = result.dataQuality.sources.find((s) => s.kind === 'npi');
    expect(npiSrc?.ok).toBe(false);
  });

  it('does not throw when NPI throws — captures it as a failed source', async () => {
    await expect(
      runFacilityAdapter(maEntry(), asContext({
        dphExcel: makeDphBuffer([DPH_ROW]),
        fetchFn: makeMockFetch({ npiResults: { failWith: 'boom' } }),
      })),
    ).resolves.toBeDefined();
  });
});

describe('runFacilityAdapter — npiOnly (TN flow)', () => {
  it('returns npi-only tier when NPI succeeds', async () => {
    const result = await runFacilityAdapter(tnEntry(), asContext());
    expect(result.dataQuality.tier).toBe('npi-only');
    expect(result.dataQuality.adapter).toBe('npiOnly');
    expect(result.dataQuality.state).toBe('tn');
    expect(result.dataQuality.sources.find((s) => s.kind === 'dph')).toBeUndefined();
  });

  it('returns unavailable when NPI fails', async () => {
    const result = await runFacilityAdapter(tnEntry(), asContext({
      fetchFn: makeMockFetch({ npiResults: { failWith: 'boom' } }),
    }));
    expect(result.dataQuality.tier).toBe('unavailable');
  });
});

describe('runFacilityAdapter — manual', () => {
  it('returns full tier when manual CSV + NPI both succeed', async () => {
    const csv = 'name,address,city,state,zip,capacity\nManual ADC,1 Main St,Sacramento,CA,95814,40\n';
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({
      manualCsvText: csv,
    }));

    expect(result.dataQuality.tier).toBe('full');
    expect(result.facilities.some((f) => f.source === 'dph' && f.name === 'Manual ADC')).toBe(true);
  });

  it('returns partial when manual CSV is missing', async () => {
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({
      manualCsvText: null,
    }));
    expect(result.dataQuality.tier).toBe('partial');
  });

  it('throws-via-source when manual CSV has missing required columns', async () => {
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({
      manualCsvText: 'wrong,headers\nfoo,bar\n',
    }));
    const dphSrc = result.dataQuality.sources.find((s) => s.kind === 'dph');
    expect(dphSrc?.ok).toBe(false);
    expect(dphSrc?.note).toMatch(/missing required columns/i);
  });

  it('parses double-quoted fields that contain commas and escaped quotes', async () => {
    const csv =
      'name,address,city,state,zip,capacity\n' +
      '"Universal Industries, Inc.",1421 S Roselle Rd,Roselle,IL,60193,25\n' +
      '"The ""Sunrise"" Center","515 S Wheaton Ave, Suite 2",Wheaton,IL,60187,30\n';
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({ manualCsvText: csv }));
    const dph = result.facilities.filter((f) => f.source === 'dph');

    expect(dph.map((f) => f.name)).toEqual(['Universal Industries, Inc.', 'The "Sunrise" Center']);
    expect(dph[0]).toMatchObject({ address: '1421 S Roselle Rd', city: 'Roselle', state: 'IL', zip: '60193', capacity: 25 });
    expect(dph[1]).toMatchObject({ address: '515 S Wheaton Ave, Suite 2', city: 'Wheaton', capacity: 30 });
  });

  it('warns when manual rows have no capacity', async () => {
    const csv =
      'name,address,city,state,zip,capacity\n' +
      'Blank Cap ADC,1 Main St,Roselle,IL,60193,\n' +
      'Known Cap ADC,2 Main St,Roselle,IL,60193,40\n';
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({ manualCsvText: csv }));

    expect(result.dataQuality.tier).toBe('full');
    expect(result.dataQuality.warnings).toContain(
      'dph: 1 of 2 licensed facilities have no published capacity; feasibility math treats them as 0',
    );
  });

  it('warns when manual rows cannot be geocoded', async () => {
    const csv =
      'name,address,city,state,zip,capacity\n' +
      'Lost ADC,999 Nowhere Rd,Roselle,IL,60193,10\n' +
      'Found ADC,1 Main St,Roselle,IL,60193,10\n';
    const result = await runFacilityAdapter(
      adapterEntry('manual'),
      asContext({ manualCsvText: csv, fetchFn: makeMockFetch({ geocodeFailUrls: ['Nowhere'] }) }),
    );

    expect(result.facilities.some((f) => f.name === 'Lost ADC')).toBe(false);
    expect(result.dataQuality.warnings).toContain('dph: 1 of 2 manual CSV rows could not be geocoded and were skipped');
  });

  it('adds no manual-list warnings when every row geocodes with capacity', async () => {
    const csv = 'name,address,city,state,zip,capacity\nManual ADC,1 Main St,Sacramento,CA,95814,40\n';
    const result = await runFacilityAdapter(adapterEntry('manual'), asContext({ manualCsvText: csv }));
    expect(result.dataQuality.warnings.filter((w) => w.startsWith('dph:'))).toEqual([]);
  });
});

describe('runFacilityAdapter — scrape (stub)', () => {
  it('returns partial with a warning that scrape is not implemented', async () => {
    const result = await runFacilityAdapter(adapterEntry('scrape'), asContext());
    expect(result.dataQuality.adapter).toBe('scrape');
    expect(result.dataQuality.tier).toBe('partial');
    expect(result.dataQuality.warnings.some((w) => /not implemented/i.test(w))).toBe(true);
    const dphSrc = result.dataQuality.sources.find((s) => s.kind === 'dph');
    expect(dphSrc?.ok).toBe(false);
  });
});

describe('runFacilityAdapter — supplemental CMS Home Health', () => {
  it('appends home-health source when csv text is provided', async () => {
    const csv = [
      'State,CMS Certification Number (CCN),Provider Name,Address,City/Town,ZIP Code,Telephone Number,Type of Ownership',
      'TN,447001,VOLUNTEER HOME HEALTH,789 MAPLE DR,NASHVILLE,37203,6155551111,PROPRIETARY',
    ].join('\n');

    const result = await runFacilityAdapter(tnEntry(), asContext({
      cmsHomeHealthCsvText: csv,
    }));
    const hhSrc = result.dataQuality.sources.find((s) => s.kind === 'cms-home-health');
    expect(hhSrc?.ok).toBe(true);
    expect(hhSrc?.count).toBeGreaterThanOrEqual(1);
    // tier remains npi-only — home-health is supplemental
    expect(result.dataQuality.tier).toBe('npi-only');
  });

  it('does not append a home-health source when csv text is omitted', async () => {
    const result = await runFacilityAdapter(tnEntry(), asContext());
    expect(result.dataQuality.sources.find((s) => s.kind === 'cms-home-health')).toBeUndefined();
  });
});

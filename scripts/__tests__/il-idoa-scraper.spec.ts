import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import {
  buildSearchBody,
  buildSearchTargets,
  dedupeSites,
  parseAdultDayChainIds,
  parseCountyOptions,
  parseProviderDetails,
  toCsv,
  type IdoaProvider,
} from '../il-idoa-scraper';

const fixture = (name: string): string =>
  readFileSync(resolve(__dirname, 'fixtures/idoa', name), 'utf-8');

const provider = (name: string, address: string, zip = '60193'): IdoaProvider => ({
  name,
  locations: [{ name, address, city: 'Roselle', state: 'IL', zip, phone: '' }],
});

describe('parseCountyOptions', () => {
  it('reads county ids from the select', () => {
    const counties = parseCountyOptions(fixture('advanced.html'));
    expect(counties).toHaveLength(103);
    expect(counties.find((c) => c.name === 'Cook')?.id).toBe('16');
    expect(counties.find((c) => c.name === 'DuPage')?.id).toBe('22');
    expect(counties.find((c) => c.name === 'Sangamon')?.id).toBe('84');
  });
});

describe('buildSearchTargets', () => {
  const html = fixture('advanced.html');
  const counties = parseCountyOptions(html);
  const targets = buildSearchTargets(html, counties);

  it('searches non-Cook counties directly', () => {
    expect(targets.find((t) => t.countyId === '22')).toEqual({ label: 'DuPage (22)', countyId: '22', extra: {} });
  });

  it('splits Cook by township and Chicago ZIP', () => {
    const cook = targets.filter((t) => t.countyId === '16');
    expect(cook.length).toBeGreaterThan(50);
    expect(cook.some((t) => t.extra['SelectedTownship.TownshipId'] === '204')).toBe(true);
    const zip = cook.find((t) => t.extra['SelectedZipCode.IllinoisZipCodeId'] === '287');
    expect(zip?.extra['IsChicago']).toBe('true');
  });

  it('applies extra fields to the body', () => {
    const body = new URLSearchParams(buildSearchBody(html, '16', { 'SelectedTownship.TownshipId': '204' }));
    expect(body.get('SelectedTownship.TownshipId')).toBe('204');
    expect(body.getAll('SelectedTownship.TownshipId')).toHaveLength(1);
  });
});

describe('buildSearchBody', () => {
  const params = new URLSearchParams(buildSearchBody(fixture('advanced.html'), '22'));

  it('sets the service, county and Chicago flag', () => {
    expect(params.get('SelectedService.Id')).toBe('2');
    expect(params.get('SelectedCounty.CountyTypeId')).toBe('22');
    expect(params.get('IsChicago')).toBe('false');
  });

  it('keeps the hidden defaults and skips checkboxes', () => {
    expect(params.get('keyword')).toBe('test');
    expect(params.get('allService.SearchOptions[0].Description')).toBe('Open Saturday');
    expect(params.getAll('SelectedService.Id')).toHaveLength(1);
  });
});

describe('parseAdultDayChainIds', () => {
  it('lists the adult day providers for DuPage', () => {
    const ids = parseAdultDayChainIds(fixture('result-22.html'));
    expect(ids).toHaveLength(14);
    expect(ids).toContain('186');
    expect(ids).toContain('411');
  });

  it('returns nothing when there are no results', () => {
    expect(parseAdultDayChainIds(fixture('result-84b.html'))).toEqual([]);
  });
});

describe('parseProviderDetails', () => {
  it('parses a location', () => {
    const details = parseProviderDetails(fixture('detail-186.html'));
    expect(details.locations).toHaveLength(1);
    expect(details.locations[0]).toMatchObject({
      address: '515 S Wheaton Ave',
      city: 'Wheaton',
      state: 'IL',
      zip: '60187',
    });
  });

  it('parses the Universal Industries site', () => {
    const details = parseProviderDetails(fixture('detail-495.html'));
    expect(details.name).toBe('Universal Industries, Inc.');
    expect(details.locations[0]).toMatchObject({
      address: '1421 S Roselle Rd',
      city: 'Roselle',
      zip: '60193',
      phone: '8473067423',
    });
  });

  it('returns no locations when the provider entered none', () => {
    expect(parseProviderDetails(fixture('detail-411.html')).locations).toEqual([]);
  });
});

describe('dedupeSites', () => {
  it('drops providers with no location', () => {
    expect(dedupeSites([{ name: 'Empty', locations: [] }])).toEqual([]);
  });

  it('merges case and punctuation variants and prefers the title case name', () => {
    const sites = dedupeSites([
      provider('UNIVERSAL INDUSTRIES INC', '1421 S ROSELLE RD'),
      provider('Universal Industries, Inc.', '1421 S Roselle Rd'),
    ]);
    expect(sites).toHaveLength(1);
    expect(sites[0].name).toBe('Universal Industries, Inc.');
  });

  it('keeps distinct addresses', () => {
    const sites = dedupeSites([provider('Acme', '1 Main St'), provider('Acme', '2 Main St')]);
    expect(sites).toHaveLength(2);
  });
});

describe('toCsv', () => {
  it('writes the header and quotes fields with commas and quotes', () => {
    const csv = toCsv([
      { name: 'Universal Industries, Inc.', address: '1 "A" St', city: 'Roselle', state: 'IL', zip: '60193', capacity: '' },
    ]);
    expect(csv).toBe(
      'name,address,city,state,zip,capacity\n"Universal Industries, Inc.","1 ""A"" St",Roselle,IL,60193,\n',
    );
  });
});

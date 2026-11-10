import { mkdirSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const BASE = 'https://webapps.illinois.gov';
const SEARCH_URL = `${BASE}/AGE/ProviderProfileSearch/Search`;
const RESULTS_URL = `${SEARCH_URL}/FacilitySearchResults`;
const DETAILS_URL = `${SEARCH_URL}/ProviderDetails`;
const ADULT_DAY_SERVICE_ID = '2';
const REQUEST_DELAY_MS = 2000;
const MAX_CONSECUTIVE_ERRORS = 5;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../data/manual-licensure/il.csv');

export interface IdoaLocation {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
}

export interface IdoaProvider {
  name: string;
  locations: IdoaLocation[];
}

export interface IdoaSite {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  capacity: string;
}

export interface CountyOption {
  id: string;
  name: string;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });
}

function cleanText(text: string): string {
  return decodeEntities(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function attr(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  if (!match) return undefined;
  return decodeEntities(match[2] ?? match[3] ?? '');
}

function hasFlag(tag: string, name: string): boolean {
  return new RegExp(`\\s${name}(\\s|=|>|/)`, 'i').test(tag);
}

export function parseSelectOptions(advancedHtml: string, fieldName: string): CountyOption[] {
  const escaped = fieldName.replace(/\./g, '\\.');
  const select = new RegExp(`<select[^>]*name="${escaped}"[^>]*>([\\s\\S]*?)</select>`, 'i').exec(advancedHtml);
  if (!select) return [];
  const options: CountyOption[] = [];
  for (const match of select[1].matchAll(/<option([^>]*)>([\s\S]*?)<\/option>/gi)) {
    const id = attr(match[1], 'value');
    if (id && /^\d+$/.test(id)) options.push({ id, name: cleanText(match[2]) });
  }
  return options;
}

export function parseCountyOptions(advancedHtml: string): CountyOption[] {
  return parseSelectOptions(advancedHtml, 'SelectedCounty.CountyTypeId');
}

export function buildSearchBody(
  advancedHtml: string,
  countyId: string,
  extra: Record<string, string> = {},
): string {
  const form = /<form action="\/AGE\/ProviderProfileSearch\/Search\/FacilitySearchResults"[\s\S]*?<\/form>/i.exec(
    advancedHtml,
  );
  if (!form) throw new Error('IDoA: search form not found');

  const pairs: Array<[string, string]> = [];
  for (const match of form[0].matchAll(/<input[^>]*>/gi)) {
    const tag = match[0];
    const name = attr(tag, 'name');
    if (!name) continue;
    const type = (attr(tag, 'type') ?? 'text').toLowerCase();
    if (['checkbox', 'radio', 'button', 'submit'].includes(type)) continue;
    pairs.push([name, attr(tag, 'value') ?? '']);
  }
  for (const match of form[0].matchAll(/<select([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const name = attr(match[1], 'name');
    if (!name) continue;
    const options = [...match[2].matchAll(/<option([^>]*)>/gi)].map((o) => o[1]);
    const chosen = options.find((o) => hasFlag(o, 'selected')) ?? options[0];
    pairs.push([name, chosen === undefined ? '' : (attr(chosen, 'value') ?? '')]);
  }

  const overrides = new Map<string, string>([
    ['SelectedService.Id', ADULT_DAY_SERVICE_ID],
    ['SelectedCounty.CountyTypeId', countyId],
    ['IsChicago', 'false'],
    ...Object.entries(extra),
  ]);
  const body = new URLSearchParams();
  for (const [name, value] of pairs) {
    body.append(name, overrides.get(name) ?? value);
    overrides.delete(name);
  }
  for (const [name, value] of overrides) body.append(name, value);
  return body.toString();
}

export function parseAdultDayChainIds(resultsHtml: string): string[] {
  const heading = /<strong[^>]*>\s*Adult Day Service\s*<\/strong>/i.exec(resultsHtml);
  if (!heading) return [];
  let section = resultsHtml.slice(heading.index + heading[0].length);
  const next = /<strong[^>]*font-size:\s*2em[^>]*>/i.exec(section);
  if (next) section = section.slice(0, next.index);

  const ids: string[] = [];
  for (const match of section.matchAll(
    /<span class="pname">\s*<a href="[^"]*ProviderDetails\?ChainId=(\d+)"/gi,
  )) {
    if (!ids.includes(match[1])) ids.push(match[1]);
  }
  return ids;
}

function parseLocationBlock(block: string): IdoaLocation | null {
  const lines = block
    .split(/<br\s*\/?>/i)
    .map(cleanText)
    .filter((line) => line.length > 0);
  const cityIdx = lines.findIndex((line) => /^.+,\s*[A-Z]{2}\s+\d{5}(-\d{4})?$/.test(line));
  if (cityIdx < 1) return null;

  const cityMatch = /^(.+),\s*([A-Z]{2})\s+(\d{5})/.exec(lines[cityIdx]);
  if (!cityMatch) return null;
  const phoneLine = lines.find((line) => /^Phone:/i.test(line));
  const nameAndStreet = lines.slice(0, cityIdx);
  if (nameAndStreet.length < 2) return null;

  return {
    name: nameAndStreet[0],
    address: nameAndStreet.slice(1).join(', '),
    city: cityMatch[1].trim(),
    state: cityMatch[2],
    zip: cityMatch[3],
    phone: phoneLine ? phoneLine.replace(/^Phone:\s*/i, '').trim() : '',
  };
}

export function parseProviderDetails(html: string): IdoaProvider {
  const nameMatch = /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(html);
  const name = nameMatch ? cleanText(nameMatch[1]) : '';
  const marker = /Provider Locations:/i.exec(html);
  if (!marker) return { name, locations: [] };

  const section = html.slice(marker.index + marker[0].length);
  const locations: IdoaLocation[] = [];
  for (const match of section.matchAll(/<div class="col-lg-4">([\s\S]*?)<\/div>/gi)) {
    const location = parseLocationBlock(match[1]);
    if (location) locations.push(location);
  }
  return { name, locations };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isAllCaps(text: string): boolean {
  return text === text.toUpperCase() && text !== text.toLowerCase();
}

export function dedupeSites(providers: IdoaProvider[]): IdoaSite[] {
  const sites = new Map<string, IdoaSite>();
  for (const provider of providers) {
    for (const loc of provider.locations) {
      if (!loc.address || !loc.city || !loc.zip) continue;
      const name = loc.name || provider.name;
      const key = `${normalize(name)}|${normalize(loc.address)}|${loc.zip}`;
      const existing = sites.get(key);
      if (existing && (!isAllCaps(existing.name) || isAllCaps(name))) continue;
      sites.set(key, {
        name,
        address: loc.address,
        city: loc.city,
        state: loc.state,
        zip: loc.zip,
        capacity: '',
      });
    }
  }
  return [...sites.values()];
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: IdoaSite[]): string {
  const header = 'name,address,city,state,zip,capacity';
  const lines = rows.map((r) =>
    [r.name, r.address, r.city, r.state, r.zip, r.capacity].map(csvField).join(','),
  );
  return `${[header, ...lines].join('\n')}\n`;
}

export interface SearchTarget {
  label: string;
  countyId: string;
  extra: Record<string, string>;
}

export function buildSearchTargets(advancedHtml: string, counties: CountyOption[]): SearchTarget[] {
  const targets: SearchTarget[] = [];
  for (const county of counties) {
    if (county.name !== 'Cook') {
      targets.push({ label: `${county.name} (${county.id})`, countyId: county.id, extra: {} });
      continue;
    }
    for (const township of parseSelectOptions(advancedHtml, 'SelectedTownship.TownshipId')) {
      targets.push({
        label: `Cook township ${township.name}`,
        countyId: county.id,
        extra: { 'SelectedTownship.TownshipId': township.id },
      });
    }
    for (const zip of parseSelectOptions(advancedHtml, 'SelectedZipCode.IllinoisZipCodeId')) {
      targets.push({
        label: `Cook Chicago ZIP ${zip.name}`,
        countyId: county.id,
        extra: { IsChicago: 'true', 'SelectedZipCode.IllinoisZipCodeId': zip.id },
      });
    }
  }
  return targets;
}

class CookieJar {
  private readonly cookies = new Map<string, string>();

  absorb(response: Response): void {
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }

  header(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

class IdoaClient {
  private readonly jar = new CookieJar();
  private consecutiveErrors = 0;
  private first = true;

  async request(url: string, body?: string): Promise<string | null> {
    if (!this.first) await sleep(REQUEST_DELAY_MS);
    this.first = false;
    const headers: Record<string, string> = { 'User-Agent': USER_AGENT, Accept: 'text/html' };
    const cookie = this.jar.header();
    if (cookie) headers['Cookie'] = cookie;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Referer'] = SEARCH_URL;
    }
    try {
      const res = await fetch(url, { method: body === undefined ? 'GET' : 'POST', headers, body });
      this.jar.absorb(res);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.consecutiveErrors = 0;
      return await res.text();
    } catch (err) {
      this.consecutiveErrors++;
      console.warn(`  Request failed (${this.consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}): ${url} ${err instanceof Error ? err.message : err}`);
      if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        throw new Error('IDoA: too many consecutive errors, stopping');
      }
      return null;
    }
  }
}

export async function main(): Promise<void> {
  const client = new IdoaClient();
  const advanced = await client.request(SEARCH_URL);
  if (!advanced) throw new Error('IDoA: could not load the advanced search page');

  const counties = parseCountyOptions(advanced).filter((c) => !/out of state/i.test(c.name));
  console.log(`Found ${counties.length} counties`);

  const chainIds = new Set<string>();
  const emptyCounties: string[] = [];
  let searched = 0;
  const targets = buildSearchTargets(advanced, counties);
  console.log(`Running ${targets.length} searches`);
  for (const target of targets) {
    const html = await client.request(RESULTS_URL, buildSearchBody(advanced, target.countyId, target.extra));
    if (html === null) continue;
    searched++;
    const ids = parseAdultDayChainIds(html);
    if (ids.length === 0) emptyCounties.push(target.label);
    ids.forEach((id) => chainIds.add(id));
    console.log(`  ${target.label}: ${ids.length} adult day providers`);
  }

  const providers: IdoaProvider[] = [];
  for (const id of chainIds) {
    const html = await client.request(`${DETAILS_URL}?ChainId=${id}`);
    if (html === null) continue;
    providers.push(parseProviderDetails(html));
  }

  const noLocation = providers.filter((p) => p.locations.length === 0);
  const sites = dedupeSites(providers);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, toCsv(sites));

  console.log('\nSummary');
  console.log(`  Searches run: ${searched} of ${targets.length} (${counties.length} counties, Cook split by township and Chicago ZIP)`);
  console.log(`  Searches with zero adult day providers: ${emptyCounties.join(', ') || 'none'}`);
  console.log(`  Unique ChainIds: ${chainIds.size}`);
  console.log(`  Providers with no location: ${noLocation.length}`);
  console.log(`  Rows written: ${sites.length} to ${OUTPUT_PATH}`);
}

const invokedAsScript =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (invokedAsScript) {
  main().catch((err) => {
    console.error('IL scrape failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

import { readFileSync } from 'fs';

export interface CountyUtilizationRate {
  countyFips: string;
  countyName: string;
  beneficiariesTotal: number;
  homeHealthUsers: number;
  homeHealthPct: number;
  dataYear: number;
}

/**
 * Parse the CMS Geographic Variation Public Use File (county-level rows)
 * and extract home health utilization rates.
 *
 * Expected CSV columns (by header name):
 * - YEAR, BENE_GEO_LVL, BENE_GEO_DESC, BENE_GEO_CD, BENE_AGE_LVL
 * - BENES_TOTAL_CNT, BENES_HH_CNT, BENES_HH_PCT
 *
 * Filters to: BENE_GEO_LVL === 'County', BENE_AGE_LVL === 'All'
 * Optionally filters to a specific state FIPS prefix.
 */
export function loadUtilizationRates(
  csvPath: string,
  stateFips?: string,
): Map<string, CountyUtilizationRate> {
  const raw = readFileSync(csvPath, 'utf-8');
  return parseUtilizationCsv(raw, stateFips);
}

export function parseUtilizationCsv(
  csvContent: string,
  stateFips?: string,
): Map<string, CountyUtilizationRate> {
  const lines = csvContent.split('\n');
  if (lines.length < 2) {
    console.warn('UtilizationRateLoader: CSV has no data rows');
    return new Map();
  }

  const headers = parseCsvLine(lines[0]);
  const colIdx = (name: string): number => {
    const idx = headers.indexOf(name);
    if (idx === -1) throw new Error(`UtilizationRateLoader: missing column "${name}"`);
    return idx;
  };

  const iYear = colIdx('YEAR');
  const iGeoLvl = colIdx('BENE_GEO_LVL');
  const iGeoDesc = colIdx('BENE_GEO_DESC');
  const iGeoCd = colIdx('BENE_GEO_CD');
  const iAgeLvl = colIdx('BENE_AGE_LVL');
  const iBenes = colIdx('BENES_TOTAL_CNT');
  const iHhCnt = colIdx('BENES_HH_CNT');
  const iHhPct = colIdx('BENES_HH_PCT');

  const result = new Map<string, CountyUtilizationRate>();
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const cols = parseCsvLine(line);
    if (cols[iGeoLvl] !== 'County' || cols[iAgeLvl] !== 'All') continue;

    const countyFips = cols[iGeoCd];
    if (!countyFips || countyFips.length !== 5) {
      skipped++;
      continue;
    }

    if (stateFips && !countyFips.startsWith(stateFips)) continue;

    const beneficiaries = parseFloat(cols[iBenes]);
    const hhCnt = parseFloat(cols[iHhCnt]);
    const hhPct = parseFloat(cols[iHhPct]);

    if (isNaN(beneficiaries) || isNaN(hhCnt) || isNaN(hhPct)) {
      skipped++;
      continue;
    }

    result.set(countyFips, {
      countyFips,
      countyName: cols[iGeoDesc] ?? '',
      beneficiariesTotal: beneficiaries,
      homeHealthUsers: hhCnt,
      homeHealthPct: hhPct,
      dataYear: parseInt(cols[iYear], 10) || 0,
    });
  }

  if (skipped > 0) {
    console.warn(`UtilizationRateLoader: skipped ${skipped} malformed/suppressed rows`);
  }

  return result;
}

/** Simple CSV line parser that handles quoted fields */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export { parseCsvLine };

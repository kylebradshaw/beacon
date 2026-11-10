import { describe, it, expect } from 'vitest';
import { disabledStateWarnings, missingLicensureSourceError, parseStateArg } from '../ingest';
import { LOADED_STATE_KEYS } from '../state-registry';

const NODE = ['/usr/bin/node', '/path/to/ingest.ts'];

describe('parseStateArg', () => {
  it('defaults to LOADED_STATE_KEYS when no flag is provided', () => {
    expect(parseStateArg(NODE)).toEqual(LOADED_STATE_KEYS);
  });

  it('accepts --state ma (single)', () => {
    expect(parseStateArg([...NODE, '--state', 'ma'])).toEqual(['ma']);
  });

  it('accepts --states ma,tn (comma-separated)', () => {
    expect(parseStateArg([...NODE, '--states', 'ma,tn'])).toEqual(['ma', 'tn']);
  });

  it('trims whitespace inside --states', () => {
    expect(parseStateArg([...NODE, '--states', ' ma , tn '])).toEqual(['ma', 'tn']);
  });

  it('--states wins when both flags are present', () => {
    expect(
      parseStateArg([...NODE, '--state', 'ma', '--states', 'tn,fl']),
    ).toEqual(['tn', 'fl']);
  });

  it('throws on unknown --state value', () => {
    expect(() => parseStateArg([...NODE, '--state', 'zz'])).toThrow(
      /Unknown state key/,
    );
  });

  it('throws on unknown key in --states list', () => {
    expect(() => parseStateArg([...NODE, '--states', 'ma,zz'])).toThrow(
      /Unknown state key/,
    );
  });

  it('throws on empty --states value', () => {
    expect(() => parseStateArg([...NODE, '--states', ''])).toThrow(
      /--states value is empty/,
    );
  });

  it('accepts --states with a single state', () => {
    expect(parseStateArg([...NODE, '--states', 'ma'])).toEqual(['ma']);
  });
});

describe('missingLicensureSourceError', () => {
  const NO_INPUTS = { dphExcel: null, manualCsvText: null };

  it('flags a manual state without its CSV and names the expected path', () => {
    const msg = missingLicensureSourceError({ key: 'il', adapter: 'manual' }, NO_INPUTS);
    expect(msg).toMatch(/Manual licensure CSV not found at .*data\/manual-licensure\/il\.csv/);
  });

  it('flags MA in download mode without the DPH Excel', () => {
    const msg = missingLicensureSourceError({ key: 'ma', adapter: 'download' }, NO_INPUTS);
    expect(msg).toMatch(/DPH Excel not found at .*data\/dph-facilities\.xlsx/);
  });

  it('flags any other download state with no wired source', () => {
    expect(missingLicensureSourceError({ key: 'ny', adapter: 'download' }, NO_INPUTS)).toMatch(
      /no licensure source wired for NY/,
    );
  });

  it('returns null when the licensure input is present', () => {
    expect(
      missingLicensureSourceError({ key: 'il', adapter: 'manual' }, { dphExcel: null, manualCsvText: 'name\n' }),
    ).toBeNull();
    expect(
      missingLicensureSourceError({ key: 'ma', adapter: 'download' }, { dphExcel: new ArrayBuffer(1), manualCsvText: null }),
    ).toBeNull();
  });

  it('returns null for adapters that need no licensure list', () => {
    expect(missingLicensureSourceError({ key: 'oh', adapter: 'npiOnly' }, NO_INPUTS)).toBeNull();
    expect(missingLicensureSourceError({ key: 'ca', adapter: 'scrape' }, NO_INPUTS)).toBeNull();
  });
});

describe('disabledStateWarnings', () => {
  it('warns for each requested state on the disabled list', () => {
    const warnings = disabledStateWarnings(['ma', 'tn'], ['tn']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/TN is disabled in src\/app\/beacon\.config\.ts/);
  });

  it('stays quiet when no requested state is disabled', () => {
    expect(disabledStateWarnings(['ma', 'il'], ['tn'])).toEqual([]);
  });

  it('defaults to the shipped config, which disables TN', () => {
    expect(disabledStateWarnings(['tn'])).toHaveLength(1);
  });
});

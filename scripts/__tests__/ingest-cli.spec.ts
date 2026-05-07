import { describe, it, expect } from 'vitest';
import { parseStateArg } from '../ingest';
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

const handler = require('./index');
const { deriveCodeForDate } = require('../authenticate/lib/code-derivation');

const SEED = 'a'.repeat(64);
const REVEAL_KEY = 'c'.repeat(64);

function setEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function run(query, env = {}) {
  const prev = { AUTH_SEED: process.env.AUTH_SEED, REVEAL_KEY: process.env.REVEAL_KEY };
  setEnv('AUTH_SEED', 'AUTH_SEED' in env ? env.AUTH_SEED : SEED);
  setEnv('REVEAL_KEY', 'REVEAL_KEY' in env ? env.REVEAL_KEY : REVEAL_KEY);

  const context = {};
  return handler(context, { query }).then(() => {
    setEnv('AUTH_SEED', prev.AUTH_SEED);
    setEnv('REVEAL_KEY', prev.REVEAL_KEY);
    return context.res;
  });
}

describe('reveal endpoint', () => {
  it('returns today’s code as HTML for a valid key', async () => {
    const res = await run({ key: REVEAL_KEY });
    expect(res.status).toBe(200);
    const expected = deriveCodeForDate(SEED, new Date());
    expect(res.body).toContain(expected);
    expect(res.body).toContain(`https://beacon.sdir.cc/?access=${expected}`);
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it('404s for a wrong key', async () => {
    const res = await run({ key: 'd'.repeat(64) });
    expect(res.status).toBe(404);
  });

  it('404s when no key is supplied', async () => {
    const res = await run({});
    expect(res.status).toBe(404);
  });

  it('404s (not 500) when REVEAL_KEY is not configured', async () => {
    const res = await run({ key: REVEAL_KEY }, { REVEAL_KEY: undefined });
    expect(res.status).toBe(404);
  });

  it('404s when AUTH_SEED is not configured', async () => {
    const res = await run({ key: REVEAL_KEY }, { AUTH_SEED: undefined });
    expect(res.status).toBe(404);
  });
});

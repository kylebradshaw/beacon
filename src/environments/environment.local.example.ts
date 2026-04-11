// Copy this file to `environment.local.ts` and paste your Mapbox public token.
// `environment.local.ts` is gitignored. Never put an `sk.` (secret) token here —
// this file is bundled into the browser.
export const environment = {
  production: false,
  mapboxToken: 'pk.REPLACE_ME',
  bypassAuth: true,
};

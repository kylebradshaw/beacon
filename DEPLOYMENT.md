# DEPLOYMENT

## SNIFF TEST

`pnpm build && npx http-server dist/beacon/browser -p 4300`

http://localhost:4300/?access=j0si3

## GITHUB ACTIONS

To kick off azure deployment process in gh actions, run the following command in your terminal:

`git tag v0.1.0 && git push --tags`

## EXPOSE STATE ON MAP

  For each new state going forward, the full flow is:
  1. pnpm ingest --states <key>
  2. Flip hasArtifacts: true in both scripts/state-registry.ts and src/app/state-registry.ts
  3. pnpm build:tiles (now picks up automatically)
  4. pnpm build:manifest

## REMOVE STATE ON MAP

1. Hide from the UI (keep artifacts on disk)

Cheapest. Files stay, but no layer service will load them. Reversible by flipping the flag back.

- scripts/state-registry.ts — set fl.hasArtifacts: false (or just delete the line, it defaults to false)
- src/app/state-registry.ts — same edit
- pnpm build:manifest — manifest now reports FL as hasArtifacts: false

The *-fl-*.geojson files still live in src/assets/data/ and FL is still baked into dist/tiles/tracts.pmtiles, but the frontend short-circuit at population-layer.service.ts:279 etc. makes them dead weight.

2. Remove from frontend bundle (recommended for "I don't want it shipped")

Everything in #1, plus delete the artifacts and re-tile without FL:

# 1. flip both registries (as in step 1 above)

# 2. delete per-state artifacts
rm src/assets/data/fl-tracts.geojson \
   src/assets/data/fl-facilities.geojson \
   src/assets/data/fl-physicians.geojson \
   src/assets/data/fl-data-quality.json

# 3. rebuild the PMTiles archive — with the fix from earlier, the no-flag
#    default scans disk, so removing fl-tracts.geojson is enough to drop it
pnpm build:tiles

# 4. refresh manifest
pnpm build:manifest

After this, no FL data ships with the app. Re-adding later means re-running pnpm ingest --states fl and flipping the flag back.

# Phase 6: PMTiles Cutover Runbook

> Phase 6 of `scaling-to-50-states-implementation.md`. Build script ships in this commit; the cutover steps below require external dependencies and user execution.

## What's done in code

- `scripts/build-tiles.ts` — wraps `tippecanoe` to emit a single PMTiles archive at `dist/tiles/tracts.pmtiles` from per-state tract GeoJSON.
- `pnpm build:tiles` script registered in `package.json`.
- Unit tests cover argv parsing, tippecanoe arg construction, and zoom range invariants.
- Per-state facility/physician GeoJSON is intentionally untouched — only tracts move to tiles.

## What's pending (requires external deps + user execution)

### 1. Install `tippecanoe` locally

```bash
brew install tippecanoe
```

(or follow the felt/tippecanoe Linux instructions if not on macOS).

Verify:

```bash
tippecanoe --version
```

### 2. Run the tile build

```bash
pnpm ingest                # if tract GeoJSON is stale
pnpm build:tiles           # produces dist/tiles/tracts.pmtiles
```

Subset for iteration: `pnpm build:tiles --states ma,tn`.

Expected output size: a few MB to ~50 MB depending on state count and zoom range. The build is single-archive — adding states does not change the file's HTTP shape.

### 3. Provision Azure Blob hosting

Two options:

- **Reuse the existing assets container.** Upload `tracts.pmtiles` to the same Azure Storage container that already hosts the per-state GeoJSON. Behind the existing Azure Function password gate.
- **New container.** Create `beacon-tiles` Storage container, public-blob-read or SAS-URL gated, behind the password gate.

Either way, set CORS to allow `GET` from your deploy origin and from `localhost:4200` for dev. The PMTiles JS lib issues HTTP Range requests, which the Azure Blob `Range` header supports out of the box.

After upload, capture the URL — e.g. `https://<account>.blob.core.windows.net/<container>/tracts.pmtiles`.

### 4. Add the `pmtiles` JS lib + register the protocol

```bash
pnpm add pmtiles
```

In `src/main.ts` or `src/app/map/map-core.service.ts` (during init, before any map is created):

```ts
import { PMTiles, Protocol } from 'pmtiles';
import mapboxgl from 'mapbox-gl';

const protocol = new Protocol();
mapboxgl.addProtocol('pmtiles', protocol.tile);
```

### 5. Swap the tract source in `population-layer.service.ts`

Today (~line 155):

```ts
map.addSource(SOURCE_ID, { type: 'geojson', data: this.combinedCollection() });
```

After cutover (gated by an env flag so the swap is reversible):

```ts
if (environment.useTiles) {
  map.addSource(SOURCE_ID, {
    type: 'vector',
    url: `pmtiles://${environment.tilesUrl}`,
  });
} else {
  map.addSource(SOURCE_ID, { type: 'geojson', data: this.combinedCollection() });
}
```

Layer styles that read tract attributes need a `'source-layer': 'tracts'` line (matching the `-l tracts` in the build script). Choropleth interpolation expressions stay identical — they just read attributes from the tile features instead of GeoJSON properties.

### 6. Visual-diff E2E gate

Add a Playwright spec under `e2e/` that:

1. Loads Beacon with `useTiles: false`, takes a screenshot of the MA tract layer at a fixed zoom + center.
2. Loads with `useTiles: true`, takes the same screenshot.
3. Asserts pixel-level (or property-level) equivalence within tolerance.

This test gates the cutover. Do not flip `useTiles` to `true` by default until it passes.

For a property-level alternative (less brittle than pixel diff): query the rendered features at a known tract centroid via `map.queryRenderedFeatures()` and assert the same `pop65plus`, `score`, etc. values come back from both sources.

### 7. Flip the default

Once the visual-diff E2E is green, set `environment.useTiles: true` in `environments/environment.prod.ts`. Keep the flag for one more release as a rollback escape hatch, then delete the GeoJSON branch.

### 8. Document the re-tile rule

Re-scoring tract attributes requires a re-tile, because attributes bake at tile-build time. Add a runbook entry — for now, the rule is captured in the Phase 6 entry of `scaling-to-50-states-implementation.md`.

In Phase 7 (cron), the tile build runs as part of the scheduled job, so re-scoring → re-publish becomes automatic.

---

## Acceptance criteria recap

From `scaling-to-50-states-implementation.md` Phase 6:

- [x] Tile build step in the pipeline (`scripts/build-tiles.ts` + `pnpm build:tiles`)
- [x] Single PMTiles archive (single-output by construction)
- [ ] Tract scoring properties present in tile feature attributes (will hold once first build runs against real GeoJSON)
- [ ] PMTiles archive published to Azure Blob behind existing access path (deferred — needs hosting)
- [ ] Frontend tract source uses `pmtiles://` (deferred — gated by hosting + visual-diff)
- [ ] First-paint payload under 3 seconds with all 50 states enabled (measurable post-cutover)
- [ ] Visual-diff E2E spec gates the cutover (pending — needs both branches available)
- [ ] Re-scoring documentation (in this file)

The build half is done. The hosting + frontend cutover halves wait on tippecanoe install + Azure Blob.

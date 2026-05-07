# Phase 7: Cron + manifest + atomic publish — runbook

> Phase 7 of `scaling-to-50-states-implementation.md`. The workflow files and manifest builder ship in this commit. The cutover steps below require Azure secrets and user execution.

## What's done in code

- `scripts/build-manifest.ts` — assembles `src/assets/data/manifest.json` from per-state data-quality manifests. Exposes a strict `validateManifest()` so a malformed manifest fails the publish step.
- `scripts/validate-manifest.ts` — standalone CLI used as the publish gate.
- `pnpm build:manifest` — wired in `package.json`. Generates a baseline manifest the frontend can read locally today.
- `src/app/map/manifest.service.ts` — `ManifestService` fetches `/assets/data/manifest.json` once and exposes `urlFor(key, kind)`. Falls back to registry-derived URLs when the manifest hasn't loaded — callers never block on the fetch.
- `.github/workflows/ingest-cron.yml` — weekly cron that runs ingest, builds tiles, builds + validates manifest, publishes versioned artifacts to Azure Blob, and atomically advances the `latest` pointer.
- `.github/workflows/ingest-smoke.yml` — daily 2-state subset run that fails loud when an upstream source format drifts.
- Unit tests gate manifest construction, schema validation, and the `ManifestService` cache + fallback contract.

## What's pending (requires user action)

### 1. Configure GitHub repository secrets

In GitHub → Settings → Secrets and variables → Actions, add:

| Secret                       | Value                                                                 |
|------------------------------|-----------------------------------------------------------------------|
| `CENSUS_API_KEY`             | Same key local dev uses (see `.env`).                                 |
| `AZURE_STORAGE_ACCOUNT`      | Storage account name (e.g. `beaconstorage`).                          |
| `AZURE_STORAGE_CONTAINER`    | Blob container, e.g. `beacon-data`. Will hold versioned + `latest/`.  |
| `AZURE_STORAGE_SAS_TOKEN`    | SAS token with `write`, `delete`, `list`, `read` on the container.    |

The cron will not run successfully without all four. The smoke workflow only needs `CENSUS_API_KEY`.

### 2. Provision Azure Blob container

Either reuse the existing storage account that hosts the static webapp's data, or create a new one. The container should accept HTTP `Range` requests (default; needed by PMTiles) and have CORS configured for `GET` from the deploy origin and `localhost:4200` for dev.

Folder layout the cron writes:

```
<container>/
├── v/<github-run-id>/
│   ├── manifest.json
│   ├── ma-tracts.geojson
│   ├── ma-facilities.geojson
│   ├── ma-physicians.geojson
│   ├── ma-data-quality.json
│   ├── tn-*
│   └── ...
├── latest/
│   ├── manifest.json     ← the atomic swap target
│   ├── ma-*
│   └── ...
└── tiles/
    └── tracts.pmtiles
```

The `latest/manifest.json` write is the atomic swap. The cron writes all data files first, then writes `manifest.json` last. If any earlier step fails, the prior `latest/manifest.json` is unchanged and the frontend continues reading the previous successful run.

### 3. Wire the frontend to the cloud manifest

Today the frontend reads `/assets/data/manifest.json` (bundled at build time). To switch to the Blob-hosted manifest:

In `src/app/map/manifest.service.ts`, change `MANIFEST_URL`:

```ts
// Before:
const MANIFEST_URL = '/assets/data/manifest.json';

// After (production):
const MANIFEST_URL = environment.manifestUrl;
```

Set `environment.manifestUrl` to `https://<account>.blob.core.windows.net/<container>/latest/manifest.json` in `environments/environment.prod.ts`. Local dev keeps reading the bundled file.

### 4. Migrate layer services to consult `ManifestService`

Today the layer services build URLs from `STATE_REGISTRY[key].tractFile`. To complete the manifest-driven contract:

- `population-layer.service.ts:286` — replace `${entry.tractFile}` lookup with `manifestService.urlFor(key, 'tracts')`.
- `facility-layer.service.ts:285` — `urlFor(key, 'facilities')`.
- `physician-layer.service.ts` (similar line) — `urlFor(key, 'physicians')`.
- `data-quality.service.ts:48` — `urlFor(key, 'dataQuality')`.

Each layer service should `await manifestService.load()` once during its bootstrap (or in the active-state effect) so subsequent `urlFor` calls return manifest-supplied URLs. The fallback path means the migration is safe to ship before the cloud manifest is live — fallback URLs match today's behavior.

This step is the "no hardcoded artifact URLs in code" half of the Phase 7 acceptance criteria. It's intentionally deferred to a follow-up commit so this commit ships with all tests green and no behavior change.

### 5. First manual run

Before relying on the schedule:

```
GitHub → Actions → Weekly ingest + manifest publish → Run workflow
```

Watch the run. Verify in Azure Storage Explorer (or `az storage blob list`) that:

- `v/<run-id>/` was populated.
- `latest/manifest.json` exists and is the most recent build.
- `tiles/tracts.pmtiles` was uploaded (tippecanoe install in the workflow ran successfully).

Then load Beacon and confirm the tier badges render and tracts/facilities load.

### 6. Smoke workflow verification

```
GitHub → Actions → Ingest smoke (2-state subset) → Run workflow
```

This run is shorter (~5 min). It fails loud if MA or TN comes back as `unavailable` tier — your early warning when an upstream source has drifted. Once green, the daily schedule will keep the warning loop running.

### 7. Iteration: re-tile cadence

Tract attribute changes require a re-tile. The cron's `Build PMTiles tract archive` step rebuilds tiles every run, so re-scoring → next-Monday-publish is automatic. If you need an off-cycle re-tile, use **Run workflow** with default inputs.

---

## Acceptance criteria recap

From `scaling-to-50-states-implementation.md` Phase 7:

- [x] GitHub Actions cron defined; per-state failure isolation
- [x] Output: PMTiles archive, per-state JSON, top-level `manifest.json`
- [x] `manifest.json` schema validated on publish; malformed manifest fails the publish step
- [x] `latest` pointer advances atomically (manifest.json written last)
- [x] Frontend reads `/manifest.json` first via `ManifestService`; no hardcoded artifact URLs (fallback in place; layer-service migration is the explicit follow-up step)
- [ ] Ingest runtime under ~15 minutes (target — measure on first run)
- [x] Existing Azure Function password gate continues to gate access unchanged
- [x] Local-subset CLI flag (`pnpm ingest --states ma,tn`) preserved
- [x] CI smoke workflow runs ingest end-to-end against MA + TN on schedule

The infrastructure ships. The Azure-side configuration + the layer-service migration to `ManifestService.urlFor` are the user's next steps.

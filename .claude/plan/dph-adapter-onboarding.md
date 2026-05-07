# DPH Adapter Onboarding Runbook

> Phase 8 of `scaling-to-50-states-implementation.md`. The harness, not bespoke adapters.

This runbook is the contained, predictable unit of work for adding a new state to Beacon's facility coverage. It assumes Phase 4's `FacilityFetcher` adapter dispatcher (`scripts/facility-fetcher-adapter.ts`) is in place.

The four adapter types you can pick from:

| Adapter   | When to use                                                                 | Effort   | Resulting tier |
|-----------|-----------------------------------------------------------------------------|----------|----------------|
| `download`| State publishes a stable Excel/CSV URL                                      | low      | `full`         |
| `scrape`  | State publishes a directory only via HTML                                   | high     | `full` if the scraper holds, `partial` while it's a stub |
| `manual`  | State publishes a PDF or behind a portal — analyst extracts CSV per refresh | medium   | `full`         |
| `npiOnly` | No state-level licensure source — NPI Registry is the floor                 | trivial  | `npi-only`     |

Pick the lightest adapter that produces an honest tier. Promote later.

---

## 1. Confirm the state is in the priority queue

Open `data/state-rollout-priority.json`. The state should be present with `status: "next"` (or move it to `next` from `queued` before starting).

If the state isn't in the queue at all, add it before starting — the queue is the single record of M&A intent.

## 2. Pick the adapter

Spend 10–15 minutes searching the state's department of health / aging for an adult day health / home care licensure list. If you find:

- a stable download URL → `download`
- only an HTML directory → `scrape` (start as a stub returning `partial`; promote to a real scraper later)
- only a PDF or portal → `manual`
- nothing → `npiOnly`

Update the queue entry's `adapter` and `source` fields with what you found.

## 3. Flip `hasArtifacts: true` in both state registries

Two files mirror each other. Update both:

- **Backend:** `scripts/state-registry.ts`
- **Frontend:** `src/app/state-registry.ts`

For the entry in question, set `hasArtifacts: true` and `adapter: '<your choice>'`.

If you picked `download`, also wire the source URL through ingest — see `scripts/ingest.ts` for how MA's DPH excel is fetched. If `manual`, place the CSV at `data/<key>-facilities.csv` (this path will be passed via `--manualCsv` in the ingest CLI when 3a's manifest pipeline is built; for now, point ingest at it directly).

## 4. Run the ingest end-to-end for just this state

```bash
pnpm ingest --states <key>
```

The `--states` flag is preserved for development iteration (Phase 4). The ingest will:

- Fetch census ACS for the state
- Run the state's adapter (download / scrape / manual / npiOnly)
- Geocode any missing lat/lng
- Compute scoring per tract
- Write `<key>-tracts.geojson`, `<key>-facilities.geojson`, `<key>-physicians.geojson`, and `<key>-data-quality.json` into `src/assets/data/`

Per-state failure isolation is in effect: a thrown error in one source goes into `dataQuality.warnings` rather than killing the run.

## 5. Verify the data-quality manifest

Open `src/assets/data/<key>-data-quality.json`. Sanity checks:

- `state` matches the key
- `adapter` matches what you selected
- `tier` is the expected tier for the adapter
- `sources` has entries for every source you expected (`dph` for download/manual, `npi` always, `cms-home-health` when home-health CSV is provided)
- `lastRefresh` is a recent ISO-8601 timestamp
- `warnings` is empty or contains only non-blocking notes

If `tier` is `unavailable`, something failed — read the warnings and fix before proceeding.

## 6. Run the adapter contract test

```bash
pnpm test:scripts -- facility-fetcher-adapter
```

The contract test gates "adapter is done." It validates that every adapter type produces the same `FacilityFetchResult` shape. If your adapter introduces new fields, extend the contract test alongside the implementation.

## 7. Run the frontend lazy-load test

```bash
pnpm test
```

Specifically the `*-layer.service.spec.ts` and `data-quality.service.vitest.ts` suites. They confirm the new state lazy-loads correctly and surfaces a tier badge.

## 8. Build, run, and visually verify

```bash
pnpm start
```

Open Beacon, pick the new state from the toolbar state-picker. Verify:

- Tracts render
- Facility points render with appropriate density
- The legend shows the state name and tier badge
- For NPI-only states, facility detail tooltips show "Capacity is not published by the NPI Registry"

## 9. Update the priority queue

Move the state's entry in `data/state-rollout-priority.json` from `next` (or `queued`) to `live`. Set `owner` to the person who wired it. Note any remaining gaps (e.g. "tier is npi-only — promote when state DPH source is found").

## 10. Commit

```bash
git add scripts/state-registry.ts src/app/state-registry.ts \
        src/assets/data/<key>-* \
        data/state-rollout-priority.json
git commit -m "Onboard <state>: <adapter> tier <tier>"
```

The commit is intentionally narrow: registry flips + new artifacts + queue move. New scrapers / parsers go in their own commits.

---

## Adapter scaffolding sketches

Quick-start templates for each adapter type. Real implementations live in `scripts/facility-fetcher-adapter.ts` and adjacent modules; these are mental-model starters.

### `download` — stable URL
```ts
// In scripts/ingest.ts (or a per-state fetcher module):
const buf = await fetch(STATE_DPH_URL).then((r) => r.arrayBuffer());
// Then runFacilityAdapter(entry, { dphExcel: buf, ... }) handles the rest.
```

### `scrape` — HTML directory
```ts
// Start as a stub: return partial tier with a "scrape: not implemented" warning.
// The dispatcher already handles this via the scrape branch in
// runFacilityAdapter — the contract test covers it.
// When you build the real scraper, normalize rows into RawFacilityRow[]
// and feed them through the same downstream pipeline as the download path.
```

### `manual` — analyst-extracted CSV
```csv
name,address,city,state,zip,capacity
Example ADHC,1 Main St,City,XX,00000,40
```
Place at `data/<key>-facilities.csv`. The adapter reads this verbatim — no schema drift handling beyond column-name validation (which produces a clear error if missing).

### `npiOnly` — no state source
No code change beyond setting `adapter: 'npiOnly'` in the registry. The adapter automatically queries NPI Registry for the state and emits a `npi-only` tier.

---

## Troubleshooting

**Ingest finishes but `<key>-data-quality.json` shows `tier: 'unavailable'`** — Open `warnings`. Most common: NPI rate-limited (retry; the registry is sometimes flaky), DPH URL changed (update source in queue + registry), or geocoder returned no matches (fix addresses upstream).

**Frontend lazy-loads the state but tracts are empty** — Check the census ACS fetch in the ingest log. Most often a FIPS code typo in the registry.

**Tier badge says `npi-only` but the adapter is `download`** — `dph` source must have `ok: true` AND `count > 0` to upgrade past `npi-only`. Empty parser output (e.g. no rows match the facility-type filter in the excel) keeps you at `npi-only`.

**The state-picker shows the state but selection does nothing** — `hasArtifacts: false`. Flip to `true` after artifacts are present.

---

*Runbook ships with the harness. State-specific implementation work is parallel and unbounded; it draws from this runbook on demand.*

# Plan: Scaling Beacon to 50 States

> Source PRD: [`.claude/plan/scaling-to-50-states.md`](./scaling-to-50-states.md) — Stakeholder direction confirmed 2026-05-05.

## Architectural decisions

Durable decisions that apply across all phases. Settled here so each phase can move without re-litigating.

- **State identity**: `StateKey` is derived from a registry, not a hand-maintained literal union. The registry is the single source of truth for FIPS code, name, default center/zoom, adapter, and per-state constants.
- **Registry mirrors**: Backend (`scripts/state-registry.ts`) and frontend (`src/app/state-registry.ts`) keep their existing twin-mirror shape; expansion to 50 states + DC happens in both.
- **Facility data shape**: Per-state facility/physician data stays as small per-state JSON, lazy-loaded on viewport entry or explicit state selection. Tracts (the large payload) move to vector tiles. Facilities do not.
- **Tile format**: PMTiles, single archive containing all states, served via `pmtiles://` protocol from Azure Blob Storage. Tract scoring properties bake into tile feature attributes at build time.
- **Data-quality contract**: Every ingest run emits a per-state `dataQuality` object: `tier` (`full | partial | npi-only | unavailable`), sources used, last-refresh timestamps, per-source warnings. Frontend trust signals are driven by this metadata, never by hardcoded state knowledge.
- **Manifest**: A top-level `manifest.json` describes tier, freshness, and source provenance for every state. Frontend reads `latest/manifest.json` first, then per-state artifacts on demand.
- **Adapter pattern**: `FacilityFetcher` interface with implementations `download(url) | scrape(url) | manual(csv-path) | npiOnly()`. Each registry entry declares which adapter it uses; per-state DPH work is then a contained, predictable unit.
- **Per-state constants**: Medicaid daily reimbursement rate, sq-ft-per-participant, basic/complex staffing ratios live in a versioned data file consumed by both ingest and feasibility calculator. Unknown states fall back to documented defaults *with a flag*.
- **Refresh path**: Weekly GitHub Actions cron publishes artifacts to Azure Blob (or Cloudflare R2 if cost compels) under versioned paths; a `latest` pointer is updated atomically post-success. Per-state failures isolate — one broken DPH source must not block the other 49.
- **Auth boundary**: Existing Azure Function password gate is preserved through Phases 1–3a. No new auth surface in this plan.
- **Phase 3b shape (deferred build)**: Postgres + PostGIS + thin REST API (`/facilities`, `/tracts`, `/score`), packaged as Docker from day one (`docker-compose.yml` runs identically locally and in cloud). Default cloud target Fly.io; Azure Container Apps + Azure Postgres Flexible as documented single-cloud escape hatch. Trigger condition: a documented query pattern flat files can't serve well.
- **Frontend data-fetch interface**: Manifest-driven fetch layer introduced in Phase 7 (3a) is the stable contract. The Phase 3b API swap is internal to that layer.
- **State-rollout cadence**: Per-state DPH/Medicaid/regulatory acquisition runs continuously in parallel, ordered by Dioun's M&A priority list. "No DPH data" is a supported, banner-flagged state — never a blocker.

---

## Phase 1: State registry expansion + dynamic map view

**User stories**: 1, 3

### What to build

Expand `STATE_REGISTRY` (backend + frontend mirror) to all 50 states + DC. Replace the literal `'ma' | 'tn'` `StateKey` union with a typed registry-derived key. Replace MA-hardcoded map center/zoom with a fit-bounds computation over loaded states, with a geolocation-or-USA fallback when nothing is loaded.

The point of this slice: open Beacon and see *every* state available on the map, even if most of them are baseline/NPI-only. No data-quality UI yet, no picker yet — just the geographic reach.

### Acceptance criteria

- [ ] Backend `STATE_REGISTRY` lists all 50 states + DC with FIPS, name, and a default adapter assignment (most will start as `npiOnly`).
- [ ] Frontend `state-registry.ts` mirrors the backend, derives `StateKey` from the registry.
- [ ] No `'ma' | 'tn'` literal unions remain in code; type errors caught by `pnpm typecheck`.
- [ ] Map default view computes from loaded states (fit-bounds) with geolocation/USA fallback when no states are loaded.
- [ ] Existing 2-state ingest still produces identical output (no regression in MA/TN artifacts).
- [ ] `state-registry.spec.ts` covers expansion: adding a new state to the registry produces a valid ingest output without touching pipeline code.

---

## Phase 2: State picker UI + lazy state loading

**User stories**: 2, 6

### What to build

Add a state-picker UI in the toolbar that complements (does not replace) the existing viewport-based active-state detector. Switch layer services from "parallel-load every state on boot" to "lazy-load on state selection or viewport entry." Tract-level scoring keeps working when panning across states.

Demo result after this phase: an analyst can jump directly to any state from the picker, and panning between states triggers exactly one fetch per state.

### Acceptance criteria

- [ ] Toolbar state-picker lists all registered states; selecting a state recenters the map and loads that state's layers.
- [ ] Selecting a state emits exactly one fetch for facility/physician data; re-selecting does not re-fetch within a session.
- [ ] Panning into a new state (without using the picker) also triggers exactly one fetch for that state.
- [ ] Cross-state pan does not break tract-level scoring or layer rendering.
- [ ] E2E spec covers picker selection + lazy-load behavior.
- [ ] Initial load no longer eagerly fetches all states' facility data; first paint payload measurably smaller.

---

## Phase 3: Per-state constants + feasibility recalibration

**User stories**: 9, 10, 11

### What to build

Introduce a versioned per-state constants data file: Medicaid daily reimbursement rate, square-feet-per-participant, basic/complex staffing ratios. Site-feasibility calculator reads the active state's values instead of MA constants. Acquisition scoring surfaces comparable targets across states using normalized inputs.

Defaults: where a state's value is unknown, fall back to MA values *with an explicit flag* surfaced to the calculator UI so analysts know they're looking at a placeholder.

### Acceptance criteria

- [ ] Per-state constants table committed as a versioned data file (not code, not CLAUDE.md).
- [ ] Constants resolver returns correct values for known states; for unknown states returns MA defaults plus a warning flag.
- [ ] Feasibility calculator pro forma uses active state's Medicaid daily rate; unit test asserts MA vs TN vs FL produce different daily revenue lines.
- [ ] Calculator uses active state's sq-ft and staffing constants for capacity math.
- [ ] Calculator UI surfaces a "using default values" indicator when the active state has no curated constants.
- [ ] Acquisition scoring across states compares on normalized inputs; cross-state ranking is sensible (smoke-tested with at least 3 states).
- [ ] Existing MA calculator tests continue to pass with no behavior change for MA.

---

## Phase 4: Facility-fetcher adapter pattern + data-quality metadata

**User stories**: 14, 15, 16

### What to build

Refactor the facility-source step into a `FacilityFetcher` interface with implementations `download(url) | scrape(url) | manual(csv-path) | npiOnly()`. Each per-state registry entry declares which adapter it uses and any source URLs/files. Each ingest run emits a `dataQuality` object per state. Per-state failures isolate: one broken DPH source fails loud for that state but does not block the others.

This is the spine that makes "adding state N+1" a contained unit of work and makes Phase 5's UI possible.

### Acceptance criteria

- [ ] `FacilityFetcher` interface defined; all four adapter types implemented.
- [ ] All adapters return the same normalized facility shape with appropriate `dataQuality` metadata.
- [ ] Existing MA (download) and TN (NPI-only) flows route through the new adapter pattern with no behavior change.
- [ ] Each ingest run emits a per-state `dataQuality` object: `tier`, `sources`, `lastRefresh`, `warnings[]`.
- [ ] Adapter contract test: each adapter type produces identical output shape from a fixture input.
- [ ] Per-state failure isolation test: a thrown error in one state's source produces a documented `unavailable` tier for that state and valid output for all others.
- [ ] Local CLI flag preserved: `pnpm ingest --states ma,tn` still works.

---

## Phase 5: Data-quality badges, legend, freshness display

**User stories**: 4, 5, 8, 12

### What to build

Surface the Phase 4 metadata in the UI. Each state gets a visual badge showing data coverage tier. Facilities sourced from NPI-only states render with a tooltip note that capacity is unknown. Last-refresh timestamps show in the legend or about panel. Legend explains each tier in plain language so analysts can speak to the numbers in pitch meetings.

The contract: trust signals are driven by ingest metadata, never hardcoded state knowledge.

### Acceptance criteria

- [ ] State coverage badge renders the correct tier (`full | partial | npi-only | unavailable`) per the active state's `dataQuality`.
- [ ] Facility tooltips on NPI-only states show a "capacity unknown" note.
- [ ] Legend or about panel displays per-state last-refresh timestamp.
- [ ] Legend includes plain-language explanation of each tier.
- [ ] No state-specific UI string is hardcoded by `StateKey`; all trust signals derive from `dataQuality`.
- [ ] E2E spec covers: switching state updates the badge and tooltip behavior.

---

## Phase 6: PMTiles tract pipeline + frontend cutover

**User stories**: 7

### What to build

Add a `tippecanoe` build step that consumes per-state tract GeoJSON and emits a single PMTiles archive containing all states. Tract scoring properties (population, score, demographic breakdowns) bake into tile feature attributes. Host the PMTiles file on Azure Blob Storage. Replace the frontend Mapbox GL `geojson` source for tracts with a `vector` source pointing at the PMTiles URL via `pmtiles://`.

Per-state facility/physician GeoJSON stays as-is — only tracts move to tiles. This is the architectural delta that caps first-paint payload regardless of state count.

A visual-diff E2E gates the cutover: the choropleth must render identically (or property-equivalent) for a fixed reference state before the switch is final.

### Acceptance criteria

- [ ] `tippecanoe` build step in the ingest pipeline produces a single PMTiles archive from all per-state tract GeoJSON.
- [ ] Tract scoring properties present in tile feature attributes; re-scoring → re-tile is documented.
- [ ] PMTiles archive published to Azure Blob behind the existing access path.
- [ ] Frontend tract source uses `pmtiles://`; choropleth styling lives in the Mapbox GL style spec with tile attributes as inputs.
- [ ] First-paint payload with all 50 states enabled is under 3 seconds on a representative connection.
- [ ] Visual-diff (or property-level) E2E spec compares post-cutover tract render to pre-cutover for a reference state; must pass before merge.
- [ ] Re-scoring documentation: a tract scoring change requires a re-tile; runbook entry exists.

---

## Phase 7: Cron ingest + manifest + atomic publish (3a)

**User stories**: 13, 18, 19, 20, 22, 24

### What to build

A GitHub Actions workflow runs the existing ingest pipeline weekly, all 50 states processed with Phase 4's per-state failure isolation. Output: PMTiles archive + per-state facility/physician JSON + a top-level `manifest.json` describing tier/freshness/provenance for each state. Artifacts publish to Azure Blob (or R2 if cost compels) under versioned paths; a `latest` pointer updates atomically *after* a successful run. The frontend reads `latest/manifest.json` first, then fetches per-state artifacts on demand. Existing Azure Function password gate remains the access boundary.

A scheduled CI smoke run executes the ingest end-to-end against a 2-state subset weekly to catch source-format drift before the full cron breaks.

### Acceptance criteria

- [ ] GitHub Actions cron defined; runs weekly, processes all registered states with per-state failure isolation.
- [ ] Output of each run: PMTiles archive, per-state JSON, top-level `manifest.json`.
- [ ] `manifest.json` schema validated on publish; malformed manifest fails the publish step and `latest` does not advance.
- [ ] `latest` pointer swap is atomic — frontend never reads a half-updated dataset.
- [ ] Frontend fetches `latest/manifest.json` first, then per-state artifacts on demand; no hardcoded artifact URLs.
- [ ] Ingest runtime under ~15 minutes parallelized across 50 states (target; document actuals).
- [ ] Existing Azure Function password gate continues to gate access unchanged.
- [ ] Cost ceiling: GitHub Actions free tier + Azure Blob ≤ a few GB, no paid compute.
- [ ] Local-subset CLI flag (`pnpm ingest --states ma,tn`) preserved.
- [ ] CI smoke workflow runs ingest end-to-end against a 2-state subset on schedule.

---

## Phase 8: State-rollout queue + DPH adapter onboarding harness

**User stories**: 23

### What to build

Document and tool the per-state DPH adapter onboarding flow so the parallel data-acquisition workstream is repeatable, prioritized by Dioun's M&A list, and not bottlenecked on engineering. This phase ships the *capability* — the documented flow, registry hooks, fixture conventions, and adapter scaffolding — not bespoke per-state implementations.

Specific per-state DPH/Medicaid/regulatory work is an ongoing parallel workstream that draws from this harness when prioritized.

### Acceptance criteria

- [ ] State-rollout priority queue committed in-repo (data file or markdown table), driven by Dioun's M&A priority list.
- [ ] Adapter onboarding runbook covers: registry entry, source URL/file, adapter type selection, fixture creation, tier assignment, smoke-test step.
- [ ] Adapter scaffolding: a templated starting point for each of `download | scrape | manual | npiOnly` adapter types.
- [ ] At least one new state onboarded via the harness end-to-end as a validation pass (state TBD by M&A priority).
- [ ] Documentation references the adapter contract test (Phase 4) as the gate for "adapter is done."

---

## Phase 9: Phase 3b shape doc (deferred build)

**User stories**: 21, 25, 26, 27

### What to build

A planning artifact only — no code. Capture the Phase 3b architectural decisions in enough detail that when the trigger fires (a documented query pattern flat files can't serve well), implementation begins without re-debating shape.

Contents:

- Trigger condition definition (what query pattern qualifies).
- `docker-compose.yml` layout (two services: `postgis/postgis:16-3.4` with named volume + `api` built from Dockerfile, single compose file runs locally and in CI).
- REST surface: `/facilities`, `/tracts`, `/score` with sketch contracts.
- Cloud deploy decision rule: Fly.io default; Azure Container Apps + Azure Postgres Flexible Burstable B1ms as documented single-cloud escape hatch.
- Migration story: ingest writes can target Postgres directly when 3b is live, replacing the static-artifact publish for the dataset moved into Postgres. Static-artifact path (3a) remains as fallback and canonical export format.
- Frontend swap is internal to the manifest-driven fetch interface from Phase 7.

### Acceptance criteria

- [ ] `.claude/plan/phase-3b-postgis-api.md` exists with the above contents.
- [ ] Trigger condition is concrete enough that engineering can recognize when it has fired.
- [ ] Local-cloud parity is non-negotiable in the doc: same image runs both places, env-var-injected config only.
- [ ] Cost expectation documented: Fly.io $0–5/mo target; Azure escape hatch ~$13/mo floor.
- [ ] Phase 3b implementation is explicitly deferred — no code in this phase.

---

## Cross-cutting demo milestones

These are not phases — they are demo checkpoints that draw from completed phases.

- **2026-04-12 internal demo**: Phases 1–2 ideally landed (50-state navigability + picker). Acceptable fallback: Phase 1 only.
- **2026-05-01 broader stakeholder demo**: Phases 1–5 ideally landed (full data-quality story). Phase 6 (tiles) is the durable architecture but visual difference for the audience is small.
- **Refresh story for retainer pitch**: Phase 7 lands the "automated weekly" narrative — recurring value, not one-time engineering.

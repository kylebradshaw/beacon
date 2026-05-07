> Source memo: `docs/2026.05.05-scaling-to-50-states.md` (in-repo). Stakeholder direction confirmed 2026-05-05.

## Problem Statement

Beacon today ships static GeoJSON for 2 states (MA, TN), totaling ~9 MB. The 2-state limit is a product/demo decision — the ingestion pipeline is already FIPS-parameterized and most upstream sources (Census, NPI, CMS) are nationwide. But Dioun's M&A workflow needs nationwide visual coverage now, deepening state-by-state with licensed-facility, Medicaid-rate, and regulatory data on a weekly-refresh cadence.

The current static-files-at-boot architecture cannot survive 50 states:

- Linear extrapolation puts the asset payload at 250–350 MB, fatal for browser load.
- The ingestion script is laptop-only and runs on demand; weekly refresh by redeploy is a workflow tax that compounds with state count.
- Per-state DPH facility data has no national equivalent and varies wildly in availability and format. Without it, the site-feasibility calculator silently collapses to zero capacity for facilities sourced from NPI alone (already manifesting in TN).
- Hardcoded MA-isms — center/zoom, MassHealth $156/day, 105 CMR 158 space and staffing rules — are embedded in code and prompt context, not data.

The M&A team needs every state to be at least *navigable* fast, with explicit data-quality signals where deeper data is missing, and the operator needs a refresh path that doesn't require a redeploy.

## Solution

Three sequenced phases that take Beacon from \"2 states, ship static files\" to \"50 states, weekly refresh, ad-hoc query capable\" — without speculatively building infrastructure ahead of demand.

**Phase 1 — Generalize the data layer (small).**
Expand the state registry, replace MA-hardcoded center/zoom with dynamic defaults, ship a state-picker UI, and refactor the facility-source step into a per-state adapter pattern with explicit data-quality flags. NPI-only states render with a UI banner. Dioun's M&A team can navigate any state on day one of the rollout, even before bespoke DPH data exists.

**Phase 2 — Vector tiles for tracts (medium).**
Convert tract polygons from per-state GeoJSON to a single PMTiles archive built by tippecanoe and hosted on Azure Blob Storage. The browser fetches only tiles in view, capping first-paint payload regardless of state count. Facilities and physicians stay as small per-state JSON, lazy-loaded on viewport entry or state selection. This is the architectural delta that actually unblocks 50-state coverage in the browser.

**Phase 3 — Cron-driven ingestion + thin API (large, tiered).**
- **3a (default):** GitHub Actions runs the existing ingest weekly, writes PMTiles + per-state GeoJSON to Azure Blob (or Cloudflare R2). The frontend reads from blob URLs through the existing Azure Function password gate. Zero new database, zero servers — refresh becomes an automated artifact publish.
- **3b (deferred until needed):** When query patterns outgrow flat files (bbox queries, server-side scoring, multi-tenant), introduce Postgres + PostGIS behind a thin REST surface (`/facilities`, `/tracts`, `/score`). **Packaged as Docker from day one** — the official `postgis/postgis` image plus a containerized API service, defined in a single `docker-compose.yml` that runs identically on a developer laptop and in the cloud. Cloud deploy targets the cheapest container host that accepts the same image (Fly.io preferred for cost and Postgres+PostGIS support; Azure Container Apps + Azure Postgres Flexible if single-cloud is required).

Per-state DPH/Medicaid/regulatory data acquisition runs **in parallel** with all phases, paced by Dioun's M&A priority list rather than the engineering schedule.

## User Stories

**M&A analyst (end user):**

1. As a Dioun M&A analyst, I want to load Beacon and see all 50 states available in the map, so that I can evaluate any geography my pipeline brings me without waiting for a release.
2. As a Dioun M&A analyst, I want to pick a state from a state-picker UI, so that I can jump directly to a market without panning the map blindly.
3. As a Dioun M&A analyst, I want the map to default to a sensible view of all loaded states (or my geolocation), so that I'm not always landing in Massachusetts.
4. As a Dioun M&A analyst, I want a clear visual badge on each state showing data coverage tier (Census+DPH+Medicaid vs. Census+NPI-only vs. baseline), so that I know how much to trust the feasibility numbers.
5. As a Dioun M&A analyst, I want facilities sourced from NPI-only states to render with a tooltip note that capacity is unknown, so that I don't mistake \"no capacity data\" for \"no capacity.\"
6. As a Dioun M&A analyst, I want tract-level scoring to keep working when I pan from state to state, so that cross-state comparison is possible.
7. As a Dioun M&A analyst, I want first paint of the map under 3 seconds even with 50 states enabled, so that the tool stays demo-grade as coverage grows.
8. As a Dioun M&A analyst, I want to know when each state's data was last refreshed (visible in the legend or about panel), so that I can speak to data freshness in pitch meetings.
9. As a Dioun M&A analyst, I want the site-feasibility calculator to use the correct Medicaid daily rate for the active state (not a hardcoded MassHealth number), so that pro forma economics are credible everywhere.
10. As a Dioun M&A analyst, I want state-specific licensure constants (square footage, staffing ratios) applied automatically to feasibility calculations, so that the model reflects each state's regulatory reality.
11. As a Dioun M&A analyst, I want acquisition scoring to surface comparable targets across states, so that I can rank a TN target against a FL target on equal footing.
12. As a Dioun M&A analyst, I want the legend to explain what each data-quality tier means in plain language, so that I can explain the numbers to non-technical stakeholders.

**Operator / engineer (data + ops):**

13. As a Beacon operator, I want a weekly automated ingest that publishes refreshed artifacts without a code redeploy, so that data freshness isn't gated on engineering availability.
14. As a Beacon operator, I want a single per-state adapter interface (download / scrape / manual / NPI-only-fallback), so that adding the next state is a contained, predictable unit of work.
15. As a Beacon operator, I want each ingest run to emit explicit per-state data-quality metadata, so that the frontend can render trust signals from the data itself rather than hardcoded knowledge.
16. As a Beacon operator, I want the ingest pipeline to fail loudly per-state but continue with the others, so that one broken DPH source doesn't block the weekly refresh for 49 states.
17. As a Beacon operator, I want a curated per-state constants table (Medicaid rate, regulatory parameters) versioned in the repo, so that updates have a clear review trail and aren't buried in code or CLAUDE.md.
18. As a Beacon operator, I want the tile build to run as part of the cron, so that tract geometry stays synced with the latest scoring properties without a manual tippecanoe step.
19. As a Beacon operator, I want artifact publishing to be transactionally complete (atomic swap or versioned URLs), so that the frontend never sees a half-updated dataset.
20. As a Beacon operator, I want ingest runtime under ~15 minutes parallelized across 50 states, so that the weekly cron stays cheap and reruns are fast.
21. As a Beacon operator, I want a clear path from the static-artifact \"API\" (3a) to a real PostGIS-backed API (3b) without re-architecting the frontend, so that the upgrade is an internal swap.
22. As a Beacon operator, I want the existing Azure Function password gate to keep working unchanged through Phases 1–3a, so that the security posture doesn't regress while we scale data.
23. As a Beacon operator, I want a state-rollout priority queue driven by Dioun's M&A list, so that scraping effort is spent where it produces business value.
24. As a Beacon operator, I want the option to run ingest locally for a single state or subset (e.g. `pnpm ingest --states ma,tn`) preserved, so that development iteration stays fast.
25. As a Beacon operator, I want to bring up the full Phase 3b stack (PostGIS + API) locally with one `docker compose up`, so that I can develop and debug against the same image that runs in the cloud.
26. As a Beacon operator, I want the cloud Phase 3b deploy to use the same Docker image as local, so that \"works on my machine\" and \"works in prod\" are the same claim.
27. As a Beacon operator, I want the cheapest viable Phase 3b host (Fly.io or equivalent) selected by default, with single-cloud Azure as a documented escape hatch, so that cost stays near-zero unless we explicitly trade cost for cloud-consolidation.

**Cross-cutting:**

28. As a stakeholder in the 2026-05-01 demo, I want to demonstrate \"all 50 states navigable\" before the broader stakeholder demo, so that the scaling story is visible, not just narrated.
29. As the consultant pitching the AI/tech retainer, I want the data refresh story to land as \"automated weekly,\" so that ongoing data work is positioned as recurring value, not one-time engineering.

## Implementation Decisions

**Phase 1 — Data layer generalization**

- Expand `STATE_REGISTRY` (and frontend mirror) to all 50 states + DC. Replace the literal `'ma' | 'tn'` `StateKey` union with a typed registry-derived key.
- Introduce a `FacilityFetcher` interface with implementations: `download(url)`, `scrape(url)`, `manual(csv-path)`, and `npiOnly()`. Each per-state registry entry declares which adapter it uses and any source URLs/files.
- Each ingest run emits a `dataQuality` object per state: tier (`full | partial | npi-only | unavailable`), sources used, last-refresh timestamps, and per-source warnings.
- New per-state constants module: Medicaid daily reimbursement rate, square-feet-per-participant, basic/complex staffing ratios. Default to MA values where unknown, but flagged.
- Map default center/zoom becomes a function of loaded states (fit-bounds) with a geolocation-or-USA fallback when nothing is loaded.
- New state-picker UI surfaces in the toolbar; complements (does not replace) the existing viewport-based active-state detector.
- Frontend gains a data-quality legend and per-facility tooltip notes driven by ingest metadata, not hardcoded state knowledge.
- Layer services switch from \"parallel-load every state on boot\" to \"lazy-load on state selection or viewport entry.\"

**Phase 2 — Vector tiles for tracts**

- Add a `tippecanoe` build step that consumes per-state tract GeoJSON and emits a single PMTiles archive containing all states.
- Tract scoring properties (population, score, demographic breakdowns) bake into tile feature attributes at tile-build time. Re-scoring requires a re-tile.
- Frontend Mapbox GL `geojson` source for tracts is replaced with a `vector` source pointing at the PMTiles URL via `pmtiles://` protocol.
- Per-state facility/physician GeoJSON stays as-is (small, lazy-loaded). Only tracts move to tiles.
- PMTiles file is hosted on Azure Blob Storage (preferred — keeps everything in the existing cloud) behind the same access path as the rest of the assets.
- Choropleth styling lives in the frontend Mapbox GL style spec; tile attributes are the inputs.

**Phase 3a — Cron-driven static-artifact \"API\"**

- A GitHub Actions workflow runs the existing ingest pipeline weekly (chosen cadence). All 50 states processed with per-state failure isolation.
- Output of each run: PMTiles archive + per-state facility/physician JSON + a top-level manifest describing tier, freshness, and source provenance for each state.
- Artifacts published to Azure Blob Storage (or Cloudflare R2 if cost compels) under versioned paths; a `latest` pointer is updated atomically after a successful run.
- The existing Azure Function password gate is the access boundary; no new auth surface in 3a.
- Frontend reads `latest/manifest.json` first, then fetches per-state artifacts on demand.
- Cost ceiling for 3a: GitHub Actions free tier + Azure Blob storage at ≤ a few GB. No paid compute.

**Phase 3b — Postgres + PostGIS API, Dockerized (deferred build, decided shape)**

- Trigger condition: a documented query pattern that flat files can't serve well (e.g. arbitrary bbox queries across all 50 states, server-side scoring, per-user filters).
- **Container strategy: Docker is the unit of deployment.** A `docker-compose.yml` at the repo root defines two services: `postgis` (using the official `postgis/postgis:16-3.4` image with a named volume for data) and `api` (a small Node or Python service built from a `Dockerfile` in the repo, exposing the REST surface). The same compose file runs locally and in CI; the same `api` image is pushed to a registry and deployed to the cloud host.
- Stack: Postgres + PostGIS for geospatial queries, schema-managed migrations (e.g. `node-pg-migrate` / `sqitch` / equivalent), REST endpoints `/facilities`, `/tracts`, `/score`.
- **Cloud deploy target (default): Fly.io** — accepts the same Docker image, offers managed Postgres with the PostGIS extension enabled, supports scale-to-zero on the API container. Expected cost at this scale: $0–5/mo. **Escape hatch (single-cloud):** Azure Container Apps for the API + Azure Postgres Flexible Burstable B1ms with PostGIS extension; ~$13/mo floor. The decision rule: pick Fly unless single-cloud Azure becomes a hard requirement.
- Local/cloud parity is a non-negotiable: the API service runs from an identical image in both environments. Environment-specific config (DB URL, secrets, log level) is injected via env vars, never baked in.
- Ingest writes can target the same Postgres instance directly when 3b is live (replacing the static-artifact publish step for the dataset moved into Postgres). Until then, the cron continues publishing flat artifacts and 3b is a read-side overlay.
- Frontend swaps its data-fetch layer behind a stable interface introduced in 3a (manifest-driven), so the migration is internal.
- Static-artifact path (3a) remains as a fallback for offline/dev and as the canonical export format.

**Cross-cutting**

- Per-state DPH/Medicaid/regulatory data acquisition runs continuously in parallel with phases, ordered by Dioun's M&A priority list. \"States with no DPH data\" is a supported, banner-flagged state — not a blocker.
- All runtime-variable inputs (Medicaid rates, regulatory constants, source URLs) live in versioned data files, not in code or CLAUDE.md.

## Testing Decisions

A good test here exercises external behavior — the contract a user, frontend, or downstream caller sees — not implementation internals. Tests should survive an internal refactor of the module under test.

**Unit / integration tests (Vitest, alongside existing `scripts/__tests__/`):**

- `FacilityFetcher` adapter contract: each adapter type (download, scrape, manual, npi-only) returns the same normalized facility shape with appropriate `dataQuality` metadata. Prior art: existing `facility-fetcher.spec.ts`, `home-health-fetcher.spec.ts`, `npi-fetcher.spec.ts`.
- State registry expansion: adding a new state with each adapter type produces a valid ingest output without touching pipeline code. Prior art: `state-registry.spec.ts`.
- Per-state constants resolver: requesting Medicaid rate / regulatory constants for a known state returns the right values; for an unknown state returns documented defaults plus a warning. New module, new spec.
- Ingest manifest builder: given mixed-quality per-state outputs, emits a manifest with correct tier, freshness, and provenance fields. New module, new spec.
- Per-state failure isolation: when one state's source throws, other states still produce output and the manifest reflects the failure. Extends existing ingest tests.

**Frontend tests (Angular + Playwright E2E, alongside existing `GeriatricProvidersPanel` E2E pattern):**

- State-picker UI lists all registered states and switching states updates the map view and active layers. New E2E spec.
- Data-quality badge renders the right tier per state and the legend explains each tier. New E2E spec.
- Lazy-load behavior: panning into a new state triggers exactly one fetch for that state's facility/physician data; panning back out doesn't re-fetch. New E2E spec.
- Vector-tile tract source renders choropleth identically (visual diff or property-level assertion) to the prior GeoJSON source for a fixed reference state. New E2E spec, gates the Phase 2 cutover.
- Feasibility calculator uses the active state's Medicaid rate and regulatory constants, not MA defaults. Extends existing calculator tests.

**Pipeline / artifact tests:**

- A scheduled CI smoke run executes the ingest end-to-end against a 2-state subset weekly to catch source-format drift before the full cron breaks. New CI workflow.
- Manifest schema is validated on publish; a malformed manifest fails the publish step and the `latest` pointer is not advanced.

**Phase 3b integration tests (when 3b is built):**

- Run against the real `postgis/postgis` container brought up by the same `docker-compose.yml` used in development — never mocked. Tests assert REST contract (`/facilities`, `/tracts`, `/score`) and PostGIS query correctness (bbox filtering, distance scoring) end-to-end.
- A separate compose target (`docker-compose.test.yml` or a profile) brings up an isolated DB with seeded fixtures so tests don't collide with local dev data.

**Out of scope for testing in this PRD:**

- Phase 3b endpoint-level tests are sketched only — concrete `/facilities`, `/tracts`, `/score` test cases ship with the 3b implementation when triggered.
- Per-state DPH scraper tests beyond the adapter contract — each scraper carries its own targeted tests when it's built.

## Out of Scope

- **Phase 3b implementation.** PRD specifies the trigger condition, the architectural shape (Docker + `postgis/postgis` + containerized API, Fly.io as default cloud target), and the stable interface only; the actual build is deferred until a documented query pattern requires it. When triggered, no further architectural debate on container/DB choice should be needed.
- **Per-state DPH adapters beyond the initial Dioun M&A priority set.** The adapter pattern ships in Phase 1; specific state implementations are an ongoing parallel workstream prioritized by acquisition pipeline, not enumerated here.
- **Auth model evolution.** The existing Azure Function password gate is preserved through 3a. Per-user auth, tenant isolation, or role-based access control are deferred.
- **Commercial real estate scrapers (LoopNet/Crexi).** Wave-2 scope per existing planning docs; unrelated to the 50-state scaling axis.
- **New care verticals** (hospice, home health expansion, group adult daycare). The scaling work is orthogonal — adding a vertical layers on top of whatever phase has shipped.
- **Mobile-specific UI.** State-picker UI and quality banners are designed for the existing desktop-first map; mobile considerations are a separate concern.
- **Real-time data streaming.** Weekly cron is the contract. Sub-weekly freshness is not a requirement.
- **Historical data / time-series.** Each refresh overwrites the latest snapshot. Time-series storage is a future concern.

## Further Notes

- The memo's analysis of \"~80% already done\" rests on the ingestion pipeline being FIPS-parameterized; this PRD's lift estimate inherits that assumption. If an unanticipated coupling is discovered during Phase 1, scope and sequencing should be revisited.
- Phase 1 alone produces shippable value (any state navigable, with quality flags) even if Phases 2 and 3 slip. Phases 2 and 3a together produce the durable 50-state architecture.
- The decision to defer Phase 3b is deliberate: build it when query patterns demand it, not before. The static-artifact path (3a) is not a temporary hack — for a read-only, low-write-frequency dataset of this size, it may be the right long-term shape.
- The 2026-04-12 internal demo and 2026-05-01 broader stakeholder demo predate this PRD; expectation-setting around \"50 states\" should reference this PRD's phased rollout, not promise simultaneous delivery.
- This PRD is the planning artifact; per-phase implementation plans should be scoped separately when each phase is committed (per stakeholder direction, 2026-05-05).

---
*PRD generated from `docs/2026.05.05-scaling-to-50-states.md` via `/write-a-prd`.*


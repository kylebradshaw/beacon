# Plan: Geriatric Care Providers Panel

> Source PRD: `.claude/prd/geriatric-care-providers-panel.md`
> Priority: Phases 1–3 are must-ship. Phase 4 is polish. Phase 5 is the regression gate.

## Architectural decisions

Durable across all phases:

- **State registry extension**: `STATE_REGISTRY` for `'ma'` and `'tn'` gains a `physicianFile` field pointing to per-state GeoJSON. Adding a third state later remains a one-file change plus an ingest run.
- **Asset filenames**: `ma-physicians.geojson`, `tn-physicians.geojson` under `src/assets/data/`. Matches the existing `{state}-{entity}.geojson` convention.
- **Physician feature schema** (GeoJSON Point properties):
  - `npi: string`
  - `name: string`
  - `taxonomy: '207QG0300X' | '363LG0600X' | '364SG0600X'`
  - `practiceName: string | null`
  - `practiceAddress: string` (street + city)
  - `medicareBenes: number | null` (`null` when suppressed/missing per CMS small-cell rule)
  - `acceptingNewMedicare: boolean | null`
  - `graduationYear: number | null`
  - `cmsDataYear: number` (latest CY in the source file at ingest time)
- **Pure layer query**: `PhysicianLayerService.findWithinRadius(centroid, radiusMiles): PhysicianFeature[]` — haversine, no DI, unit-testable.
- **Pure UI logic**: `sortProviders(providers, direction)` and `topN(providers, n)` extracted as module-level pure functions.
- **NPI link template**: identical to facility-detail — `https://npiregistry.cms.hhs.gov/provider-view/{NPI}`.
- **Tract-detail integration**: new section slotted between "Top Languages" and "Homecare Utilization." Follows existing `.section` / `.section-label` pattern. No new global styles.
- **State reset on tract change**: radius, sort direction, and expanded flag all reset when the parent tract input changes.

---

## Phase 1: Physician data ingestion pipeline (TypeScript)

**User stories**: 18, 22

### What to build

A new TypeScript fetcher under `scripts/` (working name `scripts/physician-fetcher.ts`), wired into the existing `scripts/ingest.ts` orchestrator. Same toolchain as today: `pnpm ingest` runs `tsx scripts/ingest.ts`. **No Python is introduced.** The fetcher mirrors the structure of the existing `census-fetcher.ts`, `npi-fetcher.ts`, `facility-fetcher.ts`, and `home-health-fetcher.ts` modules — typed inputs/outputs, exposed unit-testable functions, fixtures committed under `scripts/__tests__/`.

Steps the fetcher performs:

1. Pull the weekly NPPES bulk dump and filter to: `enumeration_type = NPI-1`, state in {MA, TN}, primary or secondary taxonomy in {`207QG0300X`, `363LG0600X`, `364SG0600X`}.
2. Geocode practice addresses via the Census Geocoder (free, no key); fall back to Nominatim for any miss; record lat/lng.
3. Left-join CMS Medicare Physician & Other Practitioners — by Provider (latest available CY) on NPI to attach `Tot_Benes` → `medicareBenes`. Honor CMS suppression: cells of 1–10 stay null.
4. Left-join CMS Doctors & Clinicians National Downloadable File on NPI for `acceptingNewMedicare` and `graduationYear`.
5. Emit GeoJSON Point features (handled via the existing `geojson-builder.ts` pattern) with the schema documented in Architectural decisions.

`scripts/state-registry.ts` is extended with a `physicianFile` field for `'ma'` and `'tn'`. `scripts/ingest.ts` calls the new fetcher inside its per-state loop alongside the existing tract / facility / home-health steps.

Outputs: `src/assets/data/ma-physicians.geojson`, `src/assets/data/tn-physicians.geojson`.

### Acceptance criteria

- [ ] New TypeScript fetcher exists at `scripts/physician-fetcher.ts` with typed input/output interfaces matching the conventions in `scripts/types.ts`.
- [ ] `scripts/ingest.ts` invokes the new fetcher inside its existing per-state loop; running `pnpm ingest` (default, all states) writes both `ma-physicians.geojson` and `tn-physicians.geojson`.
- [ ] A per-state run (e.g., `pnpm ingest --state ma`) writes only that state's physician file alongside the other state-scoped artifacts the orchestrator already produces.
- [ ] `scripts/state-registry.ts` exposes `physicianFile` for both states; runtime `STATE_REGISTRY` (the `src/app/` mirror) gains the same field.
- [ ] Output features carry every property in the schema; missing values are explicitly `null`, never `undefined` or `0`.
- [ ] CMS small-cell suppression is honored: any source row with `Tot_Benes` between 1 and 10 produces `medicareBenes: null` and a `medicareSuppressed: true` flag.
- [ ] At least one MA and one TN feature pass an end-to-end smoke test (real NPI, real geocode, real CMS join).
- [ ] Unit tests under `scripts/__tests__/physician-fetcher.spec.ts` cover: NPPES taxonomy filter, geocoder fallback path, CMS join with both matched and unmatched rows, suppression handling. Tests follow the structure already established in `census-fetcher.spec.ts` / `facility-fetcher.spec.ts`.
- [ ] A golden-file test feeds 5 fixture rows from each upstream source and asserts the output GeoJSON matches a checked-in fixture.

---

## Phase 2: Frontend physician data layer

**User stories**: 19, 21

### What to build

A new `PhysicianLayerService` that loads per-state physician GeoJSON on app boot and exposes a pure radius query. `STATE_REGISTRY` is extended with a `physicianFile` field for MA and TN. The service mirrors `FacilityLayerService`'s loading pattern (`HttpClient.get` from `assets/data/`). The radius query is a haversine distance calculation over the in-memory feature collection — no Angular DI inside the function so it can be unit-tested standalone.

### Acceptance criteria

- [ ] `STATE_REGISTRY['ma'].physicianFile` and `STATE_REGISTRY['tn'].physicianFile` resolve to existing assets.
- [ ] `PhysicianLayerService` loads both states' GeoJSONs in parallel on app boot, alongside existing tract and facility loads.
- [ ] `findWithinRadius(centroid, radiusMiles)` returns features whose practice coordinates lie within `radiusMiles` of `centroid`, with `distanceMiles` attached on each result.
- [ ] Service exposes a `loaded` signal so consumers can render skeleton state until data is in.
- [ ] Unit tests cover: empty match, exact-radius edge match (within ±0.01 mi tolerance), multiple matches with correct distance ordering, suppressed-bene rows still returned.
- [ ] No perceptible regression in app boot time vs. pre-physician load.

---

## Phase 3: Geriatric Care Providers panel UI

**User stories**: 1, 2, 3, 4, 5, 8, 9, 10, 11, 15, 17, 20

### What to build

A new standalone Angular component `GeriatricProvidersPanelComponent` rendered inside `tract-detail` immediately above the existing HOMECARE UTILIZATION section. It accepts the selected tract centroid as an input signal, queries `PhysicianLayerService`, and renders:

- Section header "Geriatric Care Providers" with a 3 / 5 / 10 mile radius slider (default 5).
- A sortable header row for the patient column (only Patients is sortable; default descending). Other columns are non-interactive header cells.
- A data row per provider showing name, NPI link, Medicare patient count, distance, practice name/address, "accepting new Medicare patients" badge, years in practice.
- The first 8 results when there are more than 8; a "Show more (N more)" inline expand control; "Show less" collapses back to 8.
- Reset of radius, sort direction, and expanded state when the tract input changes.

Pure functions `sortProviders` and `topN` live outside the component class for unit testing.

### Acceptance criteria

- [ ] New component is slotted in `tract-detail` between "Top Languages" and "Homecare Utilization."
- [ ] Selecting a tract populates the panel; selecting a different tract resets radius (5), sort (`desc`), and expanded (`false`).
- [ ] Slider toggles between 3 / 5 / 10 miles; the displayed list updates on change.
- [ ] Default order is by Medicare patient count, descending.
- [ ] Clicking "Patients" toggles between ascending and descending; the toggle has a visible affordance (arrow or chevron).
- [ ] Each row links the provider's name (or a dedicated NPI badge) to `https://npiregistry.cms.hhs.gov/provider-view/{NPI}`, opened in a new tab with `rel="noopener"`.
- [ ] Each row shows distance to centroid (1 decimal), practice name and address, accepting-new-Medicare badge (Yes / No / —), and years in practice.
- [ ] When the result set has >8 entries, only 8 render initially with "Show more (N more)" affordance; clicking expands; "Show less" returns to 8.
- [ ] Markup uses the existing `.section` / `.section-label` pattern; no new global stylesheets.
- [ ] Unit tests cover `sortProviders` (asc, desc, stable secondary order) and `topN` (slicing, expand-all).
- [ ] Component renders without throwing for the empty-result case (Phase 4 polishes the message).

---

## Phase 4: Empty / loading / suppressed-data UX polish

**User stories**: 6, 7, 13, 14, 16

### What to build

Honest copy and UI states for the panel:

- **Loading**: skeleton rows while `PhysicianLayerService.loaded` is false.
- **Empty**: "No geriatric care providers within {radius} miles." message when the radius query returns 0.
- **Patient column header**: labeled "Medicare Beneficiaries (FFS)" with a hover tooltip explaining (a) Medicare fee-for-service only, not commercial / Advantage / Medicaid, and (b) CMS suppresses cells of 1–10.
- **Suppressed cells**: render "—" instead of `null` or `0`; cell tooltip reiterates the suppression rule.
- **Footer**: small line stamping the CMS data vintage (year), sourced from `cmsDataYear` on any non-null feature.

### Acceptance criteria

- [ ] Loading state visible during initial GeoJSON fetch; replaced by data once loaded.
- [ ] Empty state copy renders verbatim; radius value interpolated correctly; component still allows slider changes that may produce results.
- [ ] Patient column header reads "Medicare Beneficiaries (FFS)" and has the documented tooltip on hover.
- [ ] Cells with `medicareBenes === null` render "—" with a cell-level tooltip.
- [ ] Footer displays CMS data year.
- [ ] Visual snapshot or component test asserts each of: loading, empty, suppressed-cell, populated states.

---

## Phase 5: End-to-end demo-flow regression test

**User stories**: 17, 19, 20

### What to build

Extend the existing Playwright demo-flow regression test (introduced in commit `a862faf`) with assertions for the new panel. The test opens a known MA tract that should have ≥9 providers (so "Show more" is triggered) and verifies the full interaction loop. Existing Playwright tests must continue to pass.

### Acceptance criteria

- [ ] Test opens app → password gate passes → flies to a tract with ≥9 known geriatric providers → asserts the "Geriatric Care Providers" section is visible above HOMECARE UTILIZATION.
- [ ] Asserts default radius is 5 mi and default sort is patient-count descending.
- [ ] Changes radius to 3 mi → asserts the visible row count decreases (or empty-state copy appears).
- [ ] Clicks "Patients" header → asserts the order reverses (smallest patient count first).
- [ ] Clicks "Show more" → asserts more than 8 rows are now visible.
- [ ] Asserts the NPI anchor on the first row has `target="_blank"` and `href` matches `https://npiregistry.cms.hhs.gov/provider-view/{NPI}` with a real NPI.
- [ ] Selects a different tract → asserts radius resets to 5, sort to descending, and expanded state collapses to 8.
- [ ] All existing Playwright tests continue to pass.
- [ ] CI failure on this test blocks deploy.

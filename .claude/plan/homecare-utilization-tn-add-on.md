# Plan: Homecare Utilization Layer + Tennessee Expansion

> Source PRD: `.claude/prd/homecare-utilization-tn-add-on.md`
> Demo: 2026-05-04
> Priority: Phases 1–3 are must-ship. Phase 4 is the highest-impact polish. Phases 5–7 are stretch.

## Architectural decisions

Durable across all phases:

- **State registry**: paired files (`scripts/` for ingest, `src/app/` for runtime) keying on `'ma' | 'tn'`. Each entry has FIPS, friendly name, anchor list (lat/lng + recommended zoom), approximate viewport bounds, output file paths. Adding a state later = one file change + ingest run.
- **Asset filenames**: `{state}-tracts.geojson`, `{state}-facilities.geojson` under `src/assets/data/`. Existing `ma-tracts.geojson` / `ma-facilities.geojson` names preserved (no rename).
- **Tract property additions**: `homecareEligible`, `homecareReceiving`, `homecareGap`, `homecareConfidenceLow`, `homecareConfidenceHigh` all `number | null`; `homecareMissingFields: string` (comma-joined). `null` propagates to UI as `?`.
- **Facility discriminator**: `serviceType: 'adult-daycare' | 'home-health'` on `FacilityData`. Existing records default to `'adult-daycare'`. Two visually distinct pin layers, independently toggleable.
- **Filter extension**: new `layerMode` signal in `FilterService` with values `population | homecareEligible | homecareReceiving | homecareGap`. Demographic filters (age, race, income, language) only apply when `layerMode === 'population'`.
- **Estimator contract**: pure function `estimateUtilization(tract, countyRates) → UtilizationEstimate`, invoked at ingest time only. All defaults (national disability rate `0.46`, rural-flagged `0.48`, Medicare uptake `0.94`, ±25% confidence) live as named module constants so the methodology panel can reference them verbatim.
- **Data sources**: ACS B18101 (tract-level disability) extends the Census fetcher. The two new CMS CSVs are already committed to `data/`:
  - `data/cms-geographic-variation-state-county.csv` — county-level Medicare home health utilization (Geographic Variation Public Use File).
  - `data/cms-home-health-providers.csv` — national list of Medicare-certified home health agencies (Home Health Compare).
  Both are national in scope; the loader filters by state at parse time. No new state-specific TS utilities are required for TN — the existing federal sources (Census API, TIGER/Line, NPI Registry) cover every state once parameterized.
- **TN adult daycare facility coverage**: handled by extending the existing `npi-fetcher.ts` to filter on NPI taxonomy `261QA0900X` (Adult Day Care), giving cross-state adult daycare pins from a national source. Capacity will be `0` for NPI-sourced TN records (NPI does not publish capacity), matching the existing MA NPI fallback behavior. No TN-specific scraping or DHS registry ingestion is in scope.
- **Keyboard binding**: `Ctrl+ArrowLeft` / `Ctrl+ArrowRight` cycle anchors. Plain arrows continue to pan map.
- **Active state**: derived from map viewport center against state bounds, exposed as `Signal<'ma' | 'tn' | null>`. Drives anchor highlighting; available for any future state-scoped UX.
- **Honesty surfaces (three)**: per-figure tooltip, persistent `EstimateBadge` ("±25%") next to every homecare number, dedicated Methodology slide-over panel.

---

## Phase 1: Multi-state pipeline foundation

**User stories**: 16, 21, 22, 23, 25

### What to build

Lift the hardcoded MA scope out of the data pipeline and the frontend so the same code path produces and renders Tennessee. The Census fetcher is parameterized on `stateFips`. The TIGER/Line geometry fetcher is parameterized the same way. The NPI Registry fetcher is extended with the Adult Day Care taxonomy code (`261QA0900X`) so TN receives adult daycare facility pins from the same national source MA already uses (no TN-specific licensure scraping). The orchestrator loops over the `StateRegistry` and runs the per-state pipeline, writing per-state GeoJSON. The frontend loads both states' tract and facility GeoJSONs in parallel on app boot and the existing population choropleth renders correctly when the viewport pans into TN. **No homecare math yet** — this phase only proves the multi-state plumbing. Existing MA functionality unchanged.

### Source data already in place

- `data/cms-geographic-variation-state-county.csv` — committed; consumed by Phase 3.
- `data/cms-home-health-providers.csv` — committed; consumed by Phase 6.
- `data/dph-facilities.xlsx` — existing MA DPH list; consumed only for MA in this phase, untouched.
- TIGER/Line geometry, Census ACS, and NPI Registry are fetched at runtime from federal endpoints (no new files required).

### Acceptance criteria

- [ ] `StateRegistry` exists in both `scripts/` and `src/app/`, with `'ma'` and `'tn'` entries (FIPS, viewport bounds, asset paths).
- [ ] `pnpm ingest --state ma` and `pnpm ingest --state tn` both succeed and write the four expected GeoJSON files. Default `pnpm ingest` runs all registered states.
- [ ] Census fetcher and geometry fetcher both parameterize on `stateFips` (no remaining hardcoded `'25'` FIPS literals in the fetch path).
- [ ] NPI Registry fetcher includes Adult Day Care taxonomy `261QA0900X` and emits records for any state given to it; resulting TN facility GeoJSON contains at least one adult-daycare-tagged record (capacity `0` is acceptable per NPI fallback behavior).
- [ ] App loads both states' tract and facility GeoJSONs in parallel on boot; total boot-time data load remains within the existing budget (no perceptible regression on MA-anchored opening view).
- [ ] Panning the map into TN renders the population choropleth correctly using existing filters (age/race/income/language).
- [ ] Existing MA population, facility-pin, and tract-popup behavior is unchanged.
- [ ] Census fetcher unit tests extend to cover state-FIPS parameterization (MA + TN cases pass).
- [ ] NPI fetcher tests extend to cover the new adult-daycare taxonomy filter.
- [ ] Existing test suite continues to pass with no modifications outside the fetcher tests above.

---

## Phase 2: Anchor navigation + active-state detection

**User stories**: 9, 12, 13, 14, 28, 29

### What to build

Three unlabeled, visually subtle dots appear in the top-left of the toolbar — Golden Way (MA), Monteagle (TN), Tracy City (TN). Clicking a dot flies the map to that anchor's lat/lng at a zoom level that frames a roughly 20-mile catchment. `Ctrl+ArrowRight` and `Ctrl+ArrowLeft` cycle through the dots from anywhere in the app, with wrap-around. An `ActiveStateDetector` service watches map viewport and exposes the active state as an Angular signal; the active state's anchor dots render slightly more prominently than inactive-state dots. Plain arrow keys continue to pan the map (no hijacking).

### Acceptance criteria

- [ ] Three unlabeled dots render in the toolbar's top-left, sourced from `StateRegistry`.
- [ ] Clicking any dot flies the map to its anchor with the registry-defined zoom level.
- [ ] `Ctrl+ArrowRight` advances to the next anchor; `Ctrl+ArrowLeft` goes back; both wrap.
- [ ] Plain arrow keys still pan the map; no keyboard regressions.
- [ ] `ActiveStateDetector` emits `'ma'`, `'tn'`, or `null` based on viewport center vs registry bounds; updates as the user pans.
- [ ] The dot belonging to the active state is visually distinguished (e.g., slightly larger or full opacity vs. faded).
- [ ] Anchors land at zoom levels that visibly frame a roughly 20-mile catchment around the anchor point.
- [ ] Unit tests cover `AnchorNavigator` (cycling, `flyTo`, wrap-around) and `ActiveStateDetector` (in-MA, in-TN, neither).

---

## Phase 3: Homecare estimator + extended tract popup

**User stories**: 1, 2, 3, 4 (badge + tooltip surfaces), 6, 7, 15, 17, 18, 19, 20, 24

### What to build

The data pipeline learns to estimate homecare utilization. The Census fetcher additionally pulls **ACS Table B18101** for a tract-level "with a disability, 65+" count. A new `UtilizationRateLoader` parses CMS Geographic Variation Public Use File and exposes a county-level rate lookup. A new pure-function `UtilizationEstimator` takes a tract bundle plus county rates and returns `{ eligible, receiving, gap, confidenceLow, confidenceHigh, sources, missingFields }`. The estimator runs at ingest time and bakes outputs into the tract GeoJSON; `null` means a required input was unavailable. The existing tract-detail popup gains a "Homecare" section showing the three figures, each with a persistent `EstimateBadge` ("±25%") and a hover tooltip showing the inputs that produced the number. Tracts with `null` figures show `?`. The Monteagle 20-mile aggregate must fall within ±20% of the reference (~3,500 / ~900 / ~2,600).

### Acceptance criteria

- [ ] Census fetcher emits `pop65plusWithDisability` per tract, summed correctly across age/sex sub-buckets of B18101.
- [ ] `UtilizationRateLoader` parses CMS PUF, returns a county-level lookup, skips malformed rows with a warning.
- [ ] `UtilizationEstimator` is a pure function with module-level constants (`NATIONAL_DISABILITY_RATE = 0.46`, `RURAL_DISABILITY_RATE = 0.48`, `MEDICARE_UPTAKE = 0.94`, `CONFIDENCE_BAND = 0.25`); given inputs reproduces a deterministic output.
- [ ] When `pop65plusWithDisability` is present, `eligible` uses it directly; when absent, fallback rate is used and `missingFields` records the substitution.
- [ ] When county rates are absent, `receiving` and `gap` are `null` and `missingFields` records this.
- [ ] GeoJSON builder writes all six homecare fields (`Eligible`, `Receiving`, `Gap`, `ConfidenceLow`, `ConfidenceHigh`, `MissingFields`) for every tract in both MA and TN outputs.
- [ ] Tract popup renders a "Homecare" section with three figures; `?` displays for `null` values; existing demographic content is unaffected.
- [ ] `EstimateBadge` renders next to each figure with a tooltip showing the inputs used.
- [ ] Unit test: feed the estimator a Monteagle-area fixture (collection of TN tracts within 20 mi of Monteagle plus matching county rates); aggregated `eligible` is within ±20% of 3,500, `receiving` of 900, `gap` of 2,600.
- [ ] Unit tests cover `UtilizationRateLoader` (valid + malformed CSV cases), `UtilizationEstimator` edge cases (missing B18101, missing county rates, both missing), and the B18101 extension to the Census fetcher.

---

## Phase 4: Choropleth mode selector

**User stories**: 6, 8

### What to build

A new control in the toolbar lets the user switch the active tract choropleth between Population (default), Homecare Eligible, Homecare Receiving, and Homecare Gap. `FilterService` gains a `layerMode` signal driving this. The population layer service consults `layerMode` first when computing its data-driven Mapbox styling expression: in `population` mode the existing demographic filters apply; in any homecare mode the fill is keyed off the corresponding `homecare*` tract property and demographic filters are visually disabled or hidden. Tracts with `null` for the active mode render with a distinct empty/striped style (or no fill) so missing data reads as missing, not as zero.

### Acceptance criteria

- [ ] Layer-mode control is visible in the toolbar; default value is `population`.
- [ ] Switching to each homecare mode repaints the choropleth using the corresponding tract property.
- [ ] In homecare modes, tracts with `null` for that property render with an unmistakable empty style.
- [ ] In `population` mode, demographic filters work exactly as before.
- [ ] In homecare modes, demographic filter controls are visually disabled or hidden to prevent confusion.
- [ ] Unit tests cover `FilterService` `layerMode` transitions and the population layer's response to each mode.

---

## Phase 5: Methodology panel

**User stories**: 4 (panel surface), 5, 30

### What to build

A "View methodology →" link in the tract popup's Homecare section opens a slide-over `MethodologyPanel`. The panel lists the formulas (rendered with the actual constant values from the estimator module), the data sources (ACS B18101 with year, CMS Geographic Variation PUF with year, CMS Home Health Compare with year), per-state provenance notes (e.g., "TN: county-level utilization from CMS PUF; MA: same source"), and the explicit caveats (estimates only, ±20–30% variance, formal paid services only, family caregivers excluded, TennCare CHOICES not separately counted in this iteration). The panel is dismissible via close button, click-outside, or Escape.

### Acceptance criteria

- [ ] A "View methodology →" link is present in the tract-popup Homecare section.
- [ ] Clicking the link opens a slide-over panel.
- [ ] Panel content references the same numeric constants used by the estimator (no copy-paste drift).
- [ ] Panel includes formula display, data source list with vintages, per-state provenance, caveats list.
- [ ] Panel dismissible via close button, click-outside, and Escape key.
- [ ] Existing tract-popup behavior unchanged when the panel is closed.

---

## Phase 6: Home health agency facility layer

**User stories**: 10, 11

### What to build

A new `HomeHealthFetcher` parses `data/cms-home-health-providers.csv` (already committed) and emits records for the requested state. Records are tagged `serviceType: 'home-health'`, geocoded the same way as existing facilities, and merged into the per-state facility GeoJSON. The frontend facility layer service learns to render two visually distinct pin styles (one per `serviceType`) and the toolbar gains an independent visibility toggle for each layer. The existing adult daycare functionality (radius rings, popup, "65+ within radius" stats) continues to apply only to the adult daycare layer. Adult daycare TN coverage was established in Phase 1 via the NPI taxonomy extension; this phase strictly adds the new `'home-health'` layer.

### Acceptance criteria

- [ ] `HomeHealthFetcher` parses `data/cms-home-health-providers.csv`, filters by state, geocodes records, and emits facility data with `serviceType: 'home-health'`.
- [ ] Per-state facility GeoJSON contains both adult daycare and home health pins, distinguishable by `serviceType`.
- [ ] Map renders both pin layers with visually distinct styles.
- [ ] Toolbar exposes independent visibility toggles for each `serviceType`.
- [ ] Existing adult daycare facility behavior (radius rings, popup, spatial stats) is unchanged.
- [ ] Unit tests cover `HomeHealthFetcher` (sample CSV → expected records, including malformed-row tolerance, geocoding flow).

---

## Phase 7: End-to-end demo-flow regression test

**User stories**: 26, 27

### What to build

A single Playwright test that exercises the full demo flow: app loads → password gate passes → app opens on Golden Way → `Ctrl+ArrowRight` cycles to Monteagle → layer-mode switches to Homecare Gap → click on a TN tract → Homecare section visible with three numeric figures (or `?`) and `EstimateBadge` next to each → "View methodology →" link opens the panel → panel closes via Escape → `Ctrl+ArrowRight` cycles to Tracy City. Existing Playwright tests continue to pass unchanged. This test is the demo-day gate: if it goes red, demo flow is broken.

### Acceptance criteria

- [ ] New Playwright spec covers the full keystroke-by-keystroke demo flow described above.
- [ ] Test passes against the deployed preview build.
- [ ] All existing Playwright tests continue to pass.
- [ ] Test is wired into the existing CI workflow such that a failure blocks deploy.

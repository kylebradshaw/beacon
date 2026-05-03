# PRD: Homecare Utilization Layer + Tennessee Expansion (Demo Add-on)

**Target demo:** 2026-05-04
**Status:** Demo add-on, scoped tightly. The application will be re-architected from scratch post-demo, so KISS is the operating principle here — future-proof the seams that matter (state registry, pure-function estimator), not the rest.

## Problem Statement

Beacon today is a Massachusetts-only adult daycare market analysis tool. It shows where the 65+ population lives and where licensed adult daycare facilities operate — but it does not say anything about *service utilization* (who actually receives homecare today) or *unmet need* (who would qualify but isn't being served). It also cannot analyze any geography outside Massachusetts.

Dioun Health's actual buying behavior is acquiring home health companies, and there is an exploratory acquisition target area around Monteagle and Tracy City, Tennessee. When the user posed the question "for a 20-mile radius around Monteagle, TN how many people receive homecare and how many would qualify but don't?" to Claude.ai, it returned a defensible, sourced estimate (~3,500 eligible, ~900 receiving, ~2,600 gap) — but Beacon cannot show that today, on any geography. The leadership demo on 2026-05-04 needs to land that exact analysis inside the existing Beacon UI, with the same demographic fidelity (age bands, ethnicity, language, income) Beacon already shows for MA, extended to TN.

## Solution

Add a **Homecare Utilization** dimension to Beacon, computed at ingest time from public data and baked into the existing tract GeoJSON. Three new tract-level figures: *Eligible*, *Receiving*, *Gap*. Render via a new choropleth-mode selector (Population / Eligible / Receiving / Gap) and via three new lines inside the existing tract detail popup. Surface honesty about estimate precision in three places — a per-figure tooltip, a persistent "Estimated ±20–30%" pill, and a Methodology slide-over panel listing sources and formulas.

In parallel, lift the hardcoded MA scope so the same pipeline runs over Tennessee. Both states' tract and facility data load on app start; the active state is auto-detected from map viewport. Add a second facility layer for Medicare-certified home health agencies (alongside the existing adult daycare pins), toggleable.

For demo polish, add three unlabeled "anchor" dots to the toolbar — Golden Way (Waltham, MA), Monteagle (TN), and Tracy City (TN) — clickable, and cycleable via Ctrl+← / Ctrl+→.

## User Stories

1. As a Dioun Health executive, I want to see an estimate of how many people qualify for homecare services in a given census tract, so that I can identify where unmet need is concentrated.
2. As a Dioun Health executive, I want to see an estimate of how many people are currently receiving formal homecare services in a given tract, so that I can compare actual utilization against potential need.
3. As a Dioun Health executive, I want to see the difference (gap) between qualifying and receiving populations per tract, so that I can quickly identify underserved communities.
4. As a Dioun Health executive, I want every estimated number to carry a clear "Estimated ±20–30%" indicator, so that I do not misrepresent precision when discussing the analysis with the board.
5. As a Dioun Health executive, I want to open a Methodology panel that lists the data sources and formulas behind the homecare estimates, so that I can defend the analysis to skeptical stakeholders.
6. As a Dioun Health executive, I want the homecare layer to be available across both Massachusetts and Tennessee at the same fidelity, so that I can compare expansion opportunities across geographies in a single tool.
7. As a Dioun Health executive, I want tracts that lack utilization data to display a "?" placeholder rather than a zero, so that missing data is never confused with absence of need.
8. As a Dioun Health executive, I want to switch the active choropleth layer between Population (default), Homecare Eligible, Homecare Receiving, and Homecare Gap, so that I can examine different facets of the same map.
9. As a Dioun Health executive, I want the application to auto-detect the active state from the current map viewport, so that I don't have to manually switch states as I pan and zoom.
10. As a Dioun Health executive, I want to see Medicare-certified home health agency pins as a separate facility layer alongside the existing adult daycare pins, so that I can see existing competition for the homecare vertical specifically.
11. As a Dioun Health executive, I want to toggle each facility layer (adult daycare, home health) independently, so that I can analyze each care vertical without visual clutter.
12. As a Dioun Health executive presenting the demo, I want three small unlabeled anchor dots in the top-left of the toolbar — Golden Way, Monteagle, Tracy City — so that I can fly directly to the most important demo views with one click and the dots themselves feel like an easter egg rather than a labeled feature.
13. As a Dioun Health executive presenting the demo, I want to cycle between those anchor points using Ctrl+← and Ctrl+→, so that I can pace through the demo using only the keyboard.
14. As a Dioun Health executive, I want each anchor fly-to to land at a zoom level that frames the anchor point and a meaningful catchment area (roughly the 20-mile radius), so that the surrounding tracts are immediately visible for discussion.
15. As a Dioun Health executive, I want the existing tract detail popup to be extended with a new "Homecare" section showing Eligible / Receiving / Gap, so that demographic data and utilization data live in the same place.
16. As a Dioun Health executive, I want existing Massachusetts functionality — age/language/race/income filters, facility radius rings, population choropleth, tract popups — to continue working unchanged, so that the existing demo flow does not regress.
17. As a Dioun Health analyst, I want the tract-level Eligible figure to use ACS Table B18101 (measured disability counts at tract level) rather than a national average × population, so that local variation in disability prevalence is preserved in the estimate.
18. As a Dioun Health analyst, I want the Receiving figure to be derived from CMS Geographic Variation Public Use File county-level home health utilization rates, so that the number is sourced from CMS rather than guessed.
19. As a Dioun Health analyst, I want estimates committed to static GeoJSON at ingest time, so that demo-day load is instant and there is no live API risk.
20. As a Dioun Health analyst, I want the Monteagle 20-mile reference numbers (~3,500 eligible / ~900 receiving / ~2,600 gap) to fall within the estimator's aggregated output for that radius, so that the demo lands on numbers consistent with what we have already shown leadership.
21. As a Dioun Health analyst, I want the data pipeline to be re-runnable per state via a single command (e.g., `pnpm ingest --state tn`), so that adding a new state later is a low-friction operation.
22. As a Dioun Health analyst, I want CMS source files committed to the repo (or fetched once and cached locally), so that the ingest run is reproducible without network flakiness on demo day.
23. As a developer, I want the list of supported states to live in a single registry, so that adding another state in the future is a one-file change plus an ingest run.
24. As a developer, I want the utilization estimator implemented as a pure function with explicit inputs (tract demographics, county rate bundle), so that I can validate it against reference fixtures without standing up the rest of the pipeline.
25. As a developer, I want both MA and TN GeoJSON files loaded in parallel on app start, so that panning across the state border is instant with no data fetch on view change.
26. As a developer, I want every new module covered by automated tests (utilization estimator, rate loader, anchor navigator, active-state detector, census fetcher extension, home health fetcher), so that future modifications cannot silently break the homecare layer.
27. As a developer, I want a Playwright end-to-end test that exercises the demo flow — cycle anchors via Ctrl+→, verify Homecare section appears in tract popup with three numbers — so that the demo is protected against regression up to demo day.
28. As a developer, I want viewport-to-state detection isolated in its own service with a signal-based interface, so that downstream layer services react to active-state changes idiomatically in Angular.
29. As a Dioun Health executive, I want anchor dots to remain visually subtle (small, unlabeled, neutral color), so that they read as an easter egg and don't compete with the toolbar's primary controls.
30. As a Dioun Health executive, I want the Methodology panel to list per-state data source provenance (e.g., "TN: CMS Geographic Variation PUF, county-level"), so that I can answer source-of-truth questions on the spot.

## Implementation Decisions

### State scoping

- A `StateRegistry` is the architectural seam for multi-state support. It lives in two places — `scripts/` for ingest, mirrored into `src/app/` for runtime — each holding the same state metadata: FIPS code, friendly name, output filenames, anchor cities (lat/lng + recommended zoom), approximate viewport bounds.
- Initial registry: `ma` (state FIPS 25), `tn` (state FIPS 47).
- KISS for now: hardcoded list of two states. Architected for additions, but no UI for adding states dynamically.

### Data ingestion

- The Census fetcher is parameterized on `stateFips`. The previously hardcoded `MA_FIPS = '25'` becomes a function argument; everything else stays the same.
- The Census fetcher additionally pulls **ACS Table B18101 (Age × Disability Status)** to derive a tract-level "with a disability, 65+" count. This becomes the eligibility input — measured per tract rather than a national-rate guess.
- A new `UtilizationRateLoader` ingests the CMS Geographic Variation Public Use File at the county level. Output shape: `Record<countyFips, { medicareEnrolleesAge65Plus, homeHealthUsersPer100, dataYear }>`.
- A new `HomeHealthFetcher` pulls Medicare-certified home health agencies from CMS Home Health Compare (national CSV; filter by state). Output shape extends the existing `FacilityData` interface with a new `serviceType: 'adult-daycare' | 'home-health'` discriminator. Existing DPH/NPI adult daycare records are tagged `serviceType: 'adult-daycare'` for backward compatibility.
- The orchestrator (`ingest.ts`) loops over `StateRegistry`, runs the per-state pipeline, writes per-state GeoJSON files: `{stateKey}-tracts.geojson`, `{stateKey}-facilities.geojson`. Existing files (`ma-tracts.geojson`, `ma-facilities.geojson`) are produced with the new fields under their existing names — no breaking rename.
- All CMS source files committed to `data/` (gitignored only if licensing forbids). Reproducibility on demo day overrides the existing convention of fetching at runtime.

### Utilization estimator (pure function)

- Interface: `estimateUtilization(tract, countyRates) → UtilizationEstimate`.
- Inputs: tract `pop65plus`, tract `pop65plusWithDisability` (from B18101), county-level `medicareEnrolleesAge65Plus`, county-level `homeHealthUsersPer100`.
- Outputs: `eligible`, `receiving`, `gap`, `confidenceLowerBound`, `confidenceUpperBound`, `sources[]`, `missingFields[]`.
- `eligible` favors the measured B18101 disability count where available; falls back to `pop65plus × 0.46` (national) or `× 0.48` (rural-flagged county) where missing. The fallback path is recorded in `missingFields`.
- `receiving` is `(pop65plus × medicareUptakeRate) × (homeHealthUsersPer100 / 100)`. Default `medicareUptakeRate = 0.94`.
- Confidence bounds default to ±25% of the point estimate for both `eligible` and `receiving`.
- All defaults live as named constants in the estimator module so they appear verbatim in the Methodology panel copy.

### GeoJSON properties

- `FlatTractProperties` gains:
  - `homecareEligible: number | null`
  - `homecareReceiving: number | null`
  - `homecareGap: number | null`
  - `homecareConfidenceLow: number | null`
  - `homecareConfidenceHigh: number | null`
  - `homecareMissingFields: string` (comma-joined; flat GeoJSON limitation)
- `null` indicates no estimate could be produced. The UI renders `?` for `null`.

### Frontend layers and filters

- **Multi-state loader.** Both `{state}-tracts.geojson` and `{state}-facilities.geojson` for MA and TN load in parallel on app boot. No per-viewport fetch.
- **`ActiveStateDetector`** is an Angular service exposing `activeState: Signal<StateKey | null>`. Subscribed to map move events; resolves by checking which state's viewport bounds contain the map center. Drives anchor highlighting and (later) any UX that should be state-scoped.
- **Choropleth mode.** A new filter dimension `layerMode` with values `population` (default) | `homecareEligible` | `homecareReceiving` | `homecareGap`. The existing `activeColorProperty` computed signal in `FilterService` extends to consult `layerMode` first; population filters (age/language/race/income) only apply when `layerMode === 'population'`.
- **Facility layer toggle.** Two independently toggleable facility layers: adult daycare (existing) and home health agency (new). Default visibility on demo: adult daycare on for MA, home health on for TN, both available via toolbar checkboxes.
- **Tract detail popup.** Existing popup component gains a "Homecare" section rendering eligible / receiving / gap. Each number displays a small `EstimateBadge` ("±25%") and `?` if `null`. A "View methodology →" link opens the methodology panel.
- **`MethodologyPanel`** is a slide-over modal. Renders source list + formulas + caveats, with per-state data-source provenance.
- **`EstimateBadge`** is a reusable pill component. Props: confidence band (default ±25%), tooltip text.

### Anchor navigation

- **`AnchorNavigator`** Angular service owns the anchor list (sourced from `StateRegistry`), exposes `currentIndex: Signal<number>`, `flyTo(index)`, `next()`, `prev()`. Cycling wraps.
- **Anchor dots widget** in the toolbar (top-left). Three unlabeled small dots; the active anchor is rendered slightly more prominent. Click dispatches `flyTo(index)`.
- **Keyboard handler.** Global Angular host listener: `Ctrl+ArrowRight` → `next()`, `Ctrl+ArrowLeft` → `prev()`. `Ctrl` is required because plain arrow keys must continue to pan the map.
- Each anchor's `flyTo` uses the recommended zoom from its `StateRegistry` entry, sized so a 20-mile catchment is visible.

### Confidence/honesty surface (three places)

1. **Per-figure tooltip** — hovering any homecare number shows the confidence band and the estimator inputs that drove it.
2. **Persistent badge** — every homecare figure renders the `EstimateBadge` next to the value.
3. **Methodology panel** — full source list, formulas, caveats, per-state provenance.

### Backward compatibility

- Existing MA functionality unchanged: same filters, same population choropleth, same facility radius rings, same tract popup demographics. The homecare layer is additive.
- The default app load remains the existing MA view. Tennessee data is loaded but only "active" when the viewport moves there (or via anchor click).

## Testing Decisions

A good test for this PRD verifies external behavior — given known inputs, the right outputs emerge — never the internals of how Mapbox renders, how Angular schedules signals, or which CSV parser was used. Reference numbers (Claude's Monteagle estimate, MA/TN known statewide totals) drive the estimator fixtures.

### Unit tests (new)

- **`UtilizationEstimator`** — pure function, easiest to validate. Fixture: a synthetic Monteagle-area tract bundle with realistic 65+ counts and disability rates plus rural-TN county utilization rates; assert the aggregate output for the bundle falls within ±20% of Claude's reference (3,500 / 900 / 2,600). Additional cases: missing B18101 → fallback path used, `missingFields` populated; missing county rates → `null` outputs; `medicareUptakeRate` override surfaces in result.
- **`UtilizationRateLoader`** — given a sample CMS PUF CSV slice covering one MA county and one TN county, assert the loader produces correctly keyed county-level records, and that malformed rows are skipped with a warning rather than crashing.
- **`AnchorNavigator`** — given a three-anchor list, `next()` cycles 0→1→2→0, `prev()` cycles 0→2→1→0, `flyTo(i)` updates `currentIndex`. Keyboard handler: simulating `Ctrl+ArrowRight` invokes `next()`.
- **`ActiveStateDetector`** — given mocked viewport center coordinates inside MA bounds, exposes `activeState() === 'ma'`; coordinates inside TN bounds → `'tn'`; coordinates outside both → `null`.
- **Census fetcher (B18101 extension)** — extend the existing `census-fetcher.spec.ts` with a fixture row containing B18101 variables; assert tract output includes `pop65plusWithDisability` correctly summed across age/sex sub-buckets. Also assert state FIPS is now parameterized (existing test runs against `MA_FIPS`; new test runs against `TN_FIPS = '47'`).
- **`HomeHealthFetcher`** — mirrors the existing `facility-fetcher.spec.ts` pattern. Given a sample CMS Home Health Compare CSV slice, asserts records emerge with `serviceType: 'home-health'` and correct geocoding.

### Prior art

- All new fetcher/builder tests follow the structure already established in `scripts/__tests__/census-fetcher.spec.ts`, `facility-fetcher.spec.ts`, `geojson-builder.spec.ts`. Mocked HTTP, fixture inputs, asserted shape and computed fields.
- New Angular service tests follow the pattern in `src/app/filters/filter.service.spec.ts` and `src/app/map/population-layer.service.spec.ts` — signal-based state, no DOM.

### End-to-end (Playwright)

- One new test exercising the demo flow: app loads, password gate passes (existing gate), tract popup opens on click, "Homecare" section visible with three numbers (or `?`), `Ctrl+ArrowRight` cycles the active anchor, layer-mode dropdown switches the choropleth, `EstimateBadge` is visible on each homecare number.
- Existing Playwright tests must continue to pass unchanged.

## Out of Scope

- **Live recomputation of estimates at runtime.** All numbers are baked into static GeoJSON at ingest time.
- **States other than MA and TN.** The architecture supports adding more, but only those two ship for this demo.
- **Per-tract confidence bands different from ±25%.** A single confidence default applies project-wide for the demo.
- **Family/unpaid caregiver modeling.** "Receiving" counts formal paid services only, matching Claude's reference methodology.
- **TennCare CHOICES program counts as a separate "Receiving" source.** Held back; CMS Geographic Variation PUF is the single utilization source for the demo. Methodology panel notes this scope.
- **Search/geocode UI ("look up an address").** No address picker. The three anchor dots and free pan/click are the navigation surface.
- **Tract-level Medicare beneficiary counts.** Receiving math uses tract `pop65plus × default Medicare uptake (0.94)`. A future iteration could pull tract-level Medicare enrollment from CMS Beneficiary Public Use Files.
- **Deprecating the adult daycare layer.** Both layers ship side-by-side; the post-demo rebuild can decide hierarchy.
- **A new tract popup design.** The existing popup is extended, not redesigned.
- **Mobile / sub-1024px responsive design.** The existing minimum-width gate continues to apply.
- **Editable methodology / configurable rate constants in the UI.** Constants are code-level only.

## Further Notes

- **Reference fixture for the estimator test** — the Monteagle 20-mile aggregate (~3,500 / ~900 / ~2,600) is the contract. If the implementation drifts outside ±20% of those numbers, either the fixture is wrong or the constants need re-grounding before the demo.
- **`?` propagates honestly.** When `homecareGap` cannot be computed because either input is `null`, `gap` is also `null` — the UI shows `?` rather than a misleading partial.
- **Anchor easter egg intent.** The dots are deliberately unlabeled and visually subtle. Their presence is for the presenter; an audience member who notices them and asks is also a fine outcome.
- **Why ACS B18101 over ACS B18108/B18102 sub-tables.** B18101 is the most commonly available age × any-disability cross-tab at tract granularity. Sub-disability tables lose tract resolution for some geographies.
- **Why CMS Geographic Variation PUF over Medicare claims.** The PUF is freely downloadable, county-level, and updated annually — sufficient for this demo. Claims-level data would require a DUA we don't have.
- **MA fidelity for new homecare layer.** MA gets the same homecare estimates as TN via the same pipeline. If any MA tract lacks B18101 or county-level CMS data, it shows `?` per the same rule. The user's stated tolerance is "if not, add a `?` placeholder" — this is the contract.
- **Post-demo rebuild context.** The user has signaled this work is being thrown into the pre-rebuild Beacon for the 2026-05-04 demo and the application will start over from zero afterward. Architecture decisions here favor delivery speed over long-term elegance, with `StateRegistry` and the pure-function estimator as the only seams worth preserving when the rebuild happens.
- **Demo flow proposal (informational).** Open on Golden Way (MA, existing). Ctrl+→ to Monteagle (TN). Switch layer to Homecare Gap. Click a tract. Show numbers + methodology panel. Ctrl+→ to Tracy City. Repeat. Total demo motion: keyboard-only, ~30 seconds.

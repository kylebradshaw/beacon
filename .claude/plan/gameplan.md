# Beacon — Gameplan

> Current state (2026-04-11): Phases 1–6b complete. App renders a full-bleed Mapbox map with a choropleth over census tracts, facility pins with radius rings, tract/facility detail cards, dark/light toggle, and a password gate. All map data is **stub fixtures** (5 facilities, 10 axis-aligned rectangular "tracts"). Filters support age, language, race (multi-select), and income.

This document is the runway from stub-data MVP to a tool the client can actually use to pick sites. Phases are ordered so each one unlocks the next.

---

## Phase A — Real data ingestion (highest impact, unblocks everything)

Everything downstream looks fake until this lands. The rectangles go away, the pin count jumps to the full MA adult-daycare registry, and the choropleth starts telling the truth.

### A1. Census tract geometry + ACS attributes

- [ ] Create `scripts/ingest.ts` entry point; run via `tsx`.
- [ ] Download MA Census TIGER/Line tract shapefile (state 25, 2020 vintage) from `https://www2.census.gov/geo/tiger/TIGER2023/TRACT/tl_2023_25_tract.zip`.
- [ ] Parse with `shpjs` → GeoJSON in WGS84. Simplify geometry with `turf.simplify` (tolerance ~0.0005) to keep bundle under ~2MB.
- [ ] Fetch ACS 5-year estimates via `censusdis` (or raw `api.census.gov`) with key from `.env`:
  - Table B01001 (sex by age) → derive `age_pop55plus`…`age_pop85plus`.
  - Table B03002 (Hispanic/Latino origin by race) → `race_whiteNonHispanic`, `race_blackNonHispanic`, `race_asianNonHispanic`, `race_hispanicLatino`.
  - Table C16001 (language spoken at home) → `language_*`.
  - Table B19013 (median household income) → `income_median`.
- [ ] Join ACS rows to tract geometries by GEOID. Compute `areaLandSqMi` from the `ALAND` shapefile attribute and `pop65plusDensity = age_pop65plus / areaLandSqMi`.
- [ ] Write to `src/assets/data/ma-tracts.geojson`. Rerun is idempotent.
- [ ] Update `COLOR_RAMP` in `population-layer.service.ts` if real density ranges differ materially from the fixture values (likely — real 65+ counts per tract tend to max around ~1,500, densities up to ~15k/sqmi in dense Boston tracts).

**Acceptance:** Map shows ~1,500 irregular tract polygons covering all of Massachusetts. The choropleth has a visible gradient. No rectangles anywhere.

### A2. MA DPH facility ingestion

- [ ] Download the MA DPH licensed facility Excel from `https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities`. Filter by license type "Adult Day Health".
- [ ] Parse with `xlsx` → array of `{ name, address, city, zip, capacity, licenseType }`.
- [ ] Geocode addresses via Mapbox Geocoding API (token already in `.env`). Cache results in `scripts/.cache/geocode.json` to avoid re-billing on re-runs.
- [ ] Compute `pop65plus_5mi`, `_10mi`, `_15mi` per facility: for each facility, buffer with `turf.circle`, spatially join to tracts (`turf.booleanPointInPolygon` on tract centroid for speed), sum `age_pop65plus`.
- [ ] Write to `src/assets/data/ma-facilities.geojson`.

**Acceptance:** Expect ~100–150 licensed adult day health facilities across MA. All pins have non-zero buffer population counts.

### A3. NPI Registry supplement (optional safety net)

- [ ] Query NPI Registry API for taxonomy code `261QA0600X` (Adult Day Care) filtered to state MA. No key required.
- [ ] Reconcile against DPH list by fuzzy name + address match. Append any NPI-only records flagged `sourced: 'npi'`.

Only worth doing if the DPH list looks incomplete after A2.

---

## Phase B — Gap analysis engine

Once the real data is in, you can actually score opportunity.

### B1. Per-tract nearest-facility distance

- [ ] In `scripts/ingest.ts`, after facilities + tracts are built: for each tract centroid, compute haversine distance to every facility, keep the minimum. Store as `nearestFacilityMi` on tract properties.
- [ ] Also store `nearestFacilityName` for the detail card.

### B2. Opportunity score

- [ ] Add `opportunityScore` per tract, computed in ingestion:
  ```
  score = z(pop65plusDensity) * 0.4
        + z(nearestFacilityMi) * 0.3
        - z(income_median) * 0.15   // lower income → likelier MassHealth population
        + z(race_hispanicLatino + race_asianNonHispanic + race_blackNonHispanic) * 0.15
  ```
  (Weights are a first guess — land them, then tune with the client.)
- [ ] Score becomes a new choropleth option in the toolbar (`Opportunity` as a fourth color mode alongside Age / Language / Race).

### B3. Top-5 opportunity zones UI

- [ ] New `opportunities.service.ts` exposes a computed signal: top 5 tracts by `opportunityScore` that are also >5 mi from any facility.
- [ ] New right-side panel component (collapsible) lists them. Clicking a row flies the map to that tract and selects it.
- [ ] Export button → CSV of the top 20 ranked tracts (name, GEOID, 65+ pop, density, nearest facility, score).

**Acceptance:** Client can point at the Top 5 panel and say "yep, that's where we should be looking." This is the Wave 1 deliverable.

---

## Phase C — Filter polish + data presentation

These are cheap wins that make the tool feel finished.

- [ ] **Legend:** bottom-left floating legend showing the active color ramp with actual numeric stops. Updates when the filter mode changes.
- [ ] **Opportunity score in tract detail card:** rank + score breakdown (which component contributed most).
- [ ] **Filter persistence:** serialize filter state into the URL hash so views are shareable.
- [ ] **Clear filters button** in the toolbar when any non-default filter is active.
- [ ] **Race filter priority UX:** right now, selecting a race overrides the age bracket. Make this explicit in the UI — when race is active, the Age control shows as dimmed with a tooltip "paused while Race filter is active."

---

## Phase D — Wave 2: Feasibility calculator

Per `.claude/plan/wave-2-real-estate-feasibility.md`. Only start after Phase B is client-validated.

### D1. Financial model (no real estate data yet)

- [ ] New `/feasibility` route with an inputs form:
  - Bed count (default 60)
  - Care mix % (basic vs complex)
  - Target occupancy % (default 85)
  - Lease rate $/sqft/yr (manual input for now)
  - Staffing overhead multiplier
- [ ] Outputs:
  - Required sqft (beds × 50)
  - Annual revenue (beds × occupancy × $156 × 250)
  - Staffing cost (use 105 CMR 158.032 ratios)
  - Lease cost
  - Projected net margin
- [ ] Link from a tract detail card: "Model feasibility at this location" → prefills lease rate from that tract's `income_median`-based rent proxy (Phase D2).

### D2. Real estate cost overlay

- [ ] Ingest Zillow ZHVI by ZIP (free CSV from `https://www.zillow.com/research/data/`).
- [ ] Ingest Census ACS B25064 (median gross rent by tract) as commercial-rent proxy (acknowledge the commercial/residential caveat in UI copy).
- [ ] Add a "Cost" choropleth mode using median rent.

### D3. Commercial listings (stretch)

- [ ] Scrape LoopNet / Crexi for top-10 opportunity ZIPs. Store as static GeoJSON in `src/assets/data/listings.geojson`.
- [ ] Pin layer for listings that appears only when zoomed past level 11, to avoid clutter.

---

## Phase E — Multi-vertical reuse

The PRD calls out making this framework reusable for hospice and group adult daycare.

- [ ] Parameterize facility type: `scripts/ingest.ts` takes `--facility-type=adh|hospice|gadc`. Writes to `ma-facilities-{type}.geojson`.
- [ ] Runtime facility-type switcher in the toolbar. Changes data source + recomputes gap analysis client-side (or ships prebuilt scored GeoJSONs per type — simpler, probably better).

---

## Phase F — Production hardening

Save for when the client is using it in anger.

- [ ] E2E tests with Playwright: login → filter → select tract → see top-5 panel.
- [ ] Error boundary around the map: if Mapbox fails to load, show a branded fallback.
- [ ] Telemetry: Application Insights on the Azure Static Web App (already in the infra).
- [ ] Observability on the Azure Function password gate: log failed attempts with rate limiting.
- [ ] Rotate the Mapbox token to a URL-restricted public token before sharing the live URL externally.

---

## Immediate next actions (start here)

1. **Phase A1** — stand up `scripts/ingest.ts` and get real tract geometry + ACS data rendering. This is the single biggest visual/credibility win. Estimated: half a day.
2. **Phase A2** — real facility list. Another half-day including geocoding.
3. **Phase B1–B2** — compute `nearestFacilityMi` and `opportunityScore` in the ingestion script. A few hours.
4. **Phase B3** — Top-5 panel UI. A few hours.

That sequence gets you from "demo with fake rectangles" to "working opportunity scorecard for the client" in roughly 2 focused days of work.

## Nice-to-haves that keep getting deferred

- Tests for `FilterService.races` multi-select + `buildFillColor` expression path (the spec file still uses string-only assertions).
- CI step that runs `pnpm exec tsc --noEmit` on PR.
- A `make` or pnpm script alias for the ingest pipeline so the client can re-run it when DPH publishes a new list.

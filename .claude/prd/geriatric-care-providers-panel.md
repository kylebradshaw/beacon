# PRD: Geriatric Care Providers Panel

**Status:** Proposed
**Source command:** `/write-a-prd add primary care physicians that specialize in geriatrics for a selected tract above "HOMECARE UTILIZATION"…`

## Problem Statement

Beacon today shows demographics, language, and homecare utilization for any selected MA or TN census tract. It does not show **which geriatric clinicians actually serve that area**. To reason about siting greenfield adult daycare or evaluating home-health acquisition targets, the user has to leave Beacon and dig through NPI Registry by hand — too slow to do across the dozens of tracts being compared.

## Solution

Add a "Geriatric Care Providers" section to the `.tract-detail` overlay, positioned directly above HOMECARE UTILIZATION. The section lists geriatric clinicians (FM/Geri MDs and Gerontology NPs/CNSs) whose practice address falls within an adjustable radius of the selected tract's centroid, ranked by Medicare beneficiary panel size. Each row deep-links to the clinician's NPI Registry profile, mirroring how home-care facilities link out today.

Healthgrades is excluded — they have no public API and scraping violates ToS. The CMS Medicare Beneficiaries (FFS) count is the only legally publishable per-clinician volume signal and will be honestly labeled.

## User Stories

1. As a Beacon analyst evaluating a tract, I want to see the geriatric care providers serving that area, so that I can judge whether the area is over- or under-served before recommending a site.
2. As a Beacon analyst, I want the panel to appear immediately above HOMECARE UTILIZATION, so that supply-side and demand-side signals sit next to each other without scrolling.
3. As a Beacon analyst, I want providers ranked by Medicare patient count descending by default, so that the largest-panel clinicians are the first thing I see.
4. As a Beacon analyst, I want to click the "Patients" column header to toggle ascending/descending, so that I can also surface the smallest-panel clinicians (succession or referral-recruitment targets).
5. As a Beacon analyst, I want each row to show name, NPI link, Medicare patient count, distance, practice name/address, accepting-new-Medicare-patients flag, and years in practice, so that I can scan an entire row's context without leaving the panel.
6. As a Beacon analyst, I want the patient-count column honestly labeled "Medicare Beneficiaries (FFS)," so that I don't mistake it for a full patient panel.
7. As a Beacon analyst, I want a tooltip on the patient-count column explaining that CMS suppresses counts of 10 or fewer, so that I correctly interpret a "—" value.
8. As a Beacon analyst, I want a 3 / 5 / 10-mile radius slider in the panel header, so that I can widen or tighten the catchment for sparse rural vs. dense urban tracts.
9. As a Beacon analyst, I want the panel to default to a 5-mile radius, so that it matches Beacon's existing 5/10/15-mi facility gap-analysis convention.
10. As a Beacon analyst, I want the panel to show at most 8 providers initially with a "Show more" inline expand, so that the rest of `.tract-detail` doesn't get pushed off-screen.
11. As a Beacon analyst, I want clicking each provider's NPI link to open their NPI Registry profile in a new tab, so that I can verify credentials the same way I do for home-care facilities.
12. As a Beacon analyst working in Tennessee, I want this panel to populate for TN tracts using TN clinician data, so that feature parity matches the rest of the state-aware app.
13. As a Beacon analyst, I want an empty-state message ("No geriatric care providers within {radius} miles") when no clinicians match, so that I'm not left wondering whether the data failed to load.
14. As a Beacon analyst, I want the panel to clearly indicate when CMS data is unavailable for a clinician, so that I can tell the difference between "small panel" and "no data."
15. As a Beacon analyst, I want the radius, sort direction, and expanded/collapsed state to reset when I select a different tract, so that I always see the canonical default per tract.
16. As a Beacon analyst, I want the panel to indicate the CMS data vintage in a footer, so that I can answer "how recent is this?" without leaving the panel.
17. As a Dioun Health stakeholder, I want this panel to compose with existing tract context (age, language, homecare gap), so that I can build a single narrative about a tract during a demo.
18. As a developer, I want the underlying physician dataset refreshable via a single ingest command, so that annual CMS releases can be ingested without ad-hoc scripting.
19. As a developer, I want the radius query and sort logic to be pure, testable functions over the loaded GeoJSON, so that I can verify behavior without booting the Angular app.
20. As a developer, I want the new panel to follow the existing `tract-detail` `.section` / `.section-label` pattern, so that styling stays consistent.
21. As a developer, I want the new physician GeoJSON files loaded in parallel with existing tract and facility GeoJSONs on app boot, so that radius queries are instantaneous on tract click.
22. As a developer, I want the data pipeline to honor CMS small-cell suppression (1–10 → null), so that the app surfaces "—" rather than fabricating a number.

## Implementation Decisions

### Section placement and naming
- New section "Geriatric Care Providers" inserted into `tract-detail` between "Top Languages" and "Homecare Utilization."
- Markup follows existing `.section` / `.section-label` pattern; no new design primitives.

### Provider taxonomy scope
- Include NPI-1 (individual) records with **any** of:
  - `207QG0300X` — Family Medicine / Geriatric Medicine
  - `363LG0600X` — Nurse Practitioner, Gerontology
  - `364SG0600X` — Clinical Nurse Specialist, Gerontology
- Internal Medicine / Geriatric Medicine (`207RG0300X`) excluded per user direction.

### Geographic catchment
- Inclusion: practice address within adjustable radius of the selected tract's centroid.
- Radius slider exposes 3 / 5 / 10 miles; default 5.
- States: MA and TN.

### Row content (per provider)
- Provider full name
- NPI deep link → `https://npiregistry.cms.hhs.gov/provider-view/{NPI}` (same template as facilities)
- Medicare Beneficiaries (FFS) count from CMS Medicare Physician & Other Practitioners by Provider (`Tot_Benes`); "—" with tooltip when suppressed/missing
- Distance from tract centroid (miles, 1 decimal)
- Practice name and address (organization name + street, city)
- Accepting new Medicare patients (boolean badge)
- Years in practice (current year minus Care Compare graduation year, NPPES enumeration year fallback)

### Sorting and pagination
- Default sort: Medicare patient count, descending.
- Clicking the "Patients" column header toggles ascending/descending.
- "Patients" is the only sortable header (Grade dropped).
- First 8 rows shown; "Show more" expands inline; "Show less" collapses back to 8.
- Radius, sort, and expand state reset on tract change.

### Panel-level UI states
- Loading: skeleton rows.
- Empty: "No geriatric care providers within {radius} miles."
- Error: tract-detail-style fallback message; no map breakage.

### Data ingestion (TypeScript pipeline)
- New TypeScript fetcher module under `scripts/` (e.g., `scripts/physician-fetcher.ts`) wired into the existing `scripts/ingest.ts` orchestrator. Same execution model as `census-fetcher.ts`, `facility-fetcher.ts`, `home-health-fetcher.ts`, `npi-fetcher.ts` — runs via `pnpm ingest` (which is `tsx scripts/ingest.ts`).
- Steps: pull weekly NPPES bulk dump; filter to NPI-1, target state, target taxonomies; geocode practice addresses via Census Geocoder (free, no key) with Nominatim fallback; left-join CMS Medicare Physician & Other Practitioners — by Provider on NPI for `Tot_Benes`; left-join CMS Doctors & Clinicians National Downloadable File on NPI for accepting-new-patients flag and graduation year.
- Outputs: `src/assets/data/ma-physicians.geojson`, `src/assets/data/tn-physicians.geojson`.
- CMS small-cell suppression honored: cells of 1–10 left null, surfaced as "—" in UI.
- No Python is introduced; the pipeline stays inside the existing TypeScript / `tsx` toolchain.

### Frontend data layer
- New `PhysicianLayerService` mirroring `FacilityLayerService`. Loads GeoJSON via `HttpClient.get` from `STATE_REGISTRY[state].physicianFile`.
- `STATE_REGISTRY` extended with `physicianFile` field for MA and TN.
- Service exposes pure `findWithinRadius(centroid, radiusMiles)` haversine query — no Angular DI inside, unit-testable.

### Frontend panel component
- New standalone Angular `GeriatricProvidersPanelComponent`.
- Inputs: tract centroid (`{ lat, lng }`), tract change signal.
- Internal signals: `radiusMiles` (default 5), `sortDirection` (`'desc'` default), `expanded` (false).
- Renders header, radius slider (3/5/10), sortable column header for Patients, row list (8 or all), Show more/less control.
- Imported by `tract-detail.html` and slotted above HOMECARE UTILIZATION.

### Pure logic extracted
- `sortProviders(providers, direction)` and `topN(providers, n)` live outside the component class for unit testing.

## Testing Decisions

A good test here verifies external behavior — what the panel renders for given inputs, and what the layer service returns for given coordinates — never internal Angular signal plumbing.

- **`PhysicianLayerService.findWithinRadius`** — unit tests with a synthetic feature collection: zero matches, exact-radius edge, multiple matches, distance ordering, suppressed-bene rows still returned. Pure, fast, deterministic.
- **`sortProviders` / `topN`** — unit tests: descending default, ascending toggle, stable secondary order, slice correctness, expand-all behavior.
- **TypeScript ingestion fetcher** — golden-file test under `scripts/__tests__/`: feed a 5-row NPPES sample + 5-row CMS sample, assert output GeoJSON matches a checked-in fixture. Catches schema drift on annual CMS releases. Mirrors `census-fetcher.spec.ts` / `facility-fetcher.spec.ts` structure.
- **End-to-end Playwright** — extends Phase 7 demo-flow regression test (commit `a862faf`). Open a known MA tract with known providers, assert panel renders, slider at 3 mi reduces count, click "Patients" header reverses order, click NPI link opens correct URL, "Show more" reveals additional rows.

Prior art: ingestion tests follow the structure in `scripts/__tests__/census-fetcher.spec.ts` and `facility-fetcher.spec.ts`. Angular service tests follow `population-layer.service.spec.ts` (signal-based state, no DOM).

## Out of Scope

- "Grade" column of any kind. Healthgrades excluded by ToS; CMS MIPS, Care Compare star ratings, and any other quality score deferred to a future PRD.
- Map pins / heatmap for physicians. Panel-only; no new map layer.
- Commercial / Medicare Advantage / Medicaid panel size. Only Medicare FFS bene counts are publishable per-NPI.
- Internal Medicine / Geriatric Medicine (`207RG0300X`) — excluded per user direction.
- Census-tract adjacency (Queen contiguity). Centroid-radius approach selected instead.
- Acquisition score integration with physician supply (follow-up PRD).
- Provider-level filtering beyond the radius slider (taxonomy toggles, accepting-new-patients toggle).
- Authoring tools / admin UI for the physician dataset. Pipeline-only refresh.

## Further Notes

- **Data caveats in UI copy.** Patient-count column header label `Medicare Beneficiaries (FFS)`, hover tooltip explaining (a) Medicare fee-for-service only, not commercial / Advantage / Medicaid, and (b) CMS suppresses cells of 1–10.
- **Vintage labeling.** Display the CMS data year unobtrusively in the panel footer; the bene file lags ~2 years.
- **Performance.** ~150–400 geriatricians per state → GeoJSON file <200 KB; load alongside facilities, not lazily.
- **Future expansion candidates** (not in this PRD): Internal Medicine / Geriatrics taxonomy, podiatrists, palliative-care specialists, geriatric psychiatrists, home-visit specialty groups.
- **Demo timing.** Target inclusion in the 2026-04-12 internal demo if pipeline can complete a first MA pull within the next sprint; TN can lag if needed.

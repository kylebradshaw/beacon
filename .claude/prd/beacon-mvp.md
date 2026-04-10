# PRD: Beacon MVP — Adult Daycare Market Opportunity Tool

## Problem Statement

Dioun Health recently acquired Golden Way adult daycare in Waltham, MA (30 beds, capacity for 60) and wants to identify where to expand adult daycare operations across Massachusetts. Today, the leadership team has no data-driven way to answer "where should we open next?" They need to see where the 65+ population is concentrated, what demographic groups are underserved, and where existing facilities already operate — all in one view. Without this, expansion decisions rely on gut feel and anecdotal market knowledge.

The tool must be impressive enough to demonstrate the value of a data-driven approach to Dioun's leadership, serving as both a strategic decision-making tool and a proof of concept for further analytical capabilities (hospice, group adult daycare, and other care verticals).

## Solution

Beacon is a web-based interactive map tool that overlays real Census population data and licensed adult daycare facility locations on a Mapbox-powered map of Massachusetts. Users can filter the population heatmap by age bracket, ethnicity/language, and income level to identify underserved areas, and see existing facility coverage via radius rings. The tool uses real public data (Census ACS, MA DPH), runs as a static site on Azure, and is protected by a password gate.

## User Stories

1. As a Dioun Health executive, I want to see a heatmap of 65+ population density across Massachusetts census tracts, so that I can identify areas with the highest concentration of potential adult daycare clients.
2. As a Dioun Health executive, I want to filter the population heatmap by age bracket (55+, 60+, 65+, 70+, 75+, 80+, 85+), so that I can understand how population density shifts across different age thresholds.
3. As a Dioun Health executive, I want to filter the population heatmap by ethnicity/language group (top 10 groups in MA), so that I can identify areas with strong ethnic clusters that align with Dioun's language and cultural capabilities.
4. As a Dioun Health executive, I want to filter the population heatmap by income bracket (5 levels: 2 below median, at median, 2 above median), so that I can assess the economic profile of potential service areas.
5. As a Dioun Health executive, I want to see all licensed adult daycare facilities in Massachusetts displayed as pins on the map, so that I can understand the current competitive landscape.
6. As a Dioun Health executive, I want to click on a facility pin and see its name, address, and capacity, so that I can evaluate individual competitors.
7. As a Dioun Health executive, I want to toggle radius rings (5, 10, or 15 miles) around each facility, so that I can visually identify geographic gaps in coverage.
8. As a Dioun Health executive, I want to see the 65+ population count within each facility's radius, so that I can assess how saturated or underserved each facility's catchment area is.
9. As a Dioun Health executive, I want to hover over or click a census tract and see its full demographic breakdown (age distribution, ethnicity, income), so that I can drill into specific areas of interest.
10. As a Dioun Health executive, I want to switch between dark and light map styles, so that I can choose the view that works best for my environment (projector, screen share, printed screenshot).
11. As a Dioun Health executive, I want the population heatmap to re-paint in real time when I change filters, so that I can rapidly explore different demographic slices without waiting for page reloads.
12. As a Dioun Health executive, I want the default view to show 65+ population density when I first open the tool, so that I immediately see the most relevant data without configuring anything.
13. As a Dioun Health executive, I want to combine multiple filters simultaneously (e.g., 75+ Vietnamese population below median income), so that I can identify hyper-specific opportunity areas.
14. As a user accessing the tool, I want to enter a password to access the application, so that the data and tool are not publicly accessible.
15. As a user on a phone or small tablet, I want to see a clear message directing me to open the tool on a larger screen, so that I don't have a broken experience.
16. As a Dioun Health strategist, I want the population and facility data to be based on real public sources (Census ACS, MA DPH), so that I can trust the analysis and cite it in planning documents.
17. As a Dioun Health executive, I want to see the "Beacon" name in the toolbar, so that the tool feels like a product rather than a prototype.
18. As a Dioun Health executive, I want to toggle facility radius rings between 5, 10, and 15 mile options, so that I can assess service coverage at different scales.
19. As a Dioun Health executive, I want to see the map centered on Massachusetts at an appropriate zoom level on load, so that I immediately see the full state and can zoom into areas of interest.
20. As a Dioun Health executive, I want filters to be visible and accessible in a horizontal toolbar at the top of the screen, so that I can change parameters without the controls competing with the map.

## Implementation Decisions

### Stack
- Angular 21 with TypeScript for the entire codebase (frontend and data pipeline)
- Mapbox GL JS via `ngx-mapbox-gl` for map rendering
- Azure Static Web Apps for hosting (free tier)
- GitHub Actions for CI/CD deployment
- Azure Functions (serverless) for the password gate

### Data Pipeline
- TypeScript scripts executed via `tsx` for all data ingestion and transformation
- Census ACS API for population, ethnicity/language, and income data at the census tract level for Massachusetts
- MA DPH licensed facility Excel download for adult daycare locations, geocoded to lat/lng via Census Geocoder or Mapbox Geocoding API
- Turf.js for geospatial operations: radius circle generation, point-in-polygon, spatial joins for "65+ within radius" calculations
- TIGER/Line shapefiles for census tract geometry, parsed via `shpjs` or `shapefile` npm packages
- Output: static GeoJSON files committed to `src/assets/data/` and bundled as Angular assets
- Scripts are idempotent — single command `npx tsx scripts/ingest.ts` regenerates all data
- Census API key and Mapbox token configured via environment variables
- Migration path: repo-committed assets now → Azure Blob Storage later → runtime APIs eventually

### Modules
- **Data Ingestion CLI** (`scripts/`): Census fetcher, facility fetcher, GeoJSON builder, orchestrator. Runs outside Angular, outputs static assets.
- **Map Core** (Angular service + component): Owns the Mapbox instance, style switching, layer/source management, interaction event delegation. Other modules never touch Mapbox directly.
- **Population Layer** (Angular module): Loads tract GeoJSON, manages filter state (age/ethnicity/income), applies Mapbox data-driven styling expressions, emits tract detail on interaction.
- **Facility Layer** (Angular module): Loads facility GeoJSON, renders pins, manages radius ring toggle, computes and displays 65+ within radius, emits facility detail on interaction.
- **Filter Toolbar** (Angular component): Horizontal top bar with all filter controls, dark/light toggle, "Beacon" wordmark. Emits filter change events.
- **Detail Panel** (Angular component): Floating card overlay for tract or facility detail on hover/click.
- **Auth Gate**: Azure Function that validates password against env var + Angular route guard + full-screen password prompt.
- **Responsive Gate** (Angular component): Viewport width check, shows "open on desktop" message below 1024px.

### Map Configuration
- Mapbox styles: `dark-v11` and `light-v11`, toggleable at runtime
- Initial view: centered on Massachusetts, zoom level to show full state
- Population layer: choropleth fill on census tracts with data-driven color ramp
- Facility layer: point markers with optional Turf.js-generated circle polygons for radius rings
- Layer colors must be legible on both dark and light map styles

### Filter Specifications
- Age brackets: 55+, 60+, 65+ (default), 70+, 75+, 80+, 85+
- Ethnicity/language: top 10 groups that cluster in Massachusetts (to be determined from Census data during ingestion — likely includes Vietnamese, Portuguese, Chinese, Spanish, Haitian Creole, Russian, Brazilian, Cape Verdean, Cambodian/Khmer, Italian)
- Income: 5 brackets relative to tract median — well below, below, at, above, well above median
- Facility radius: 5mi, 10mi, 15mi (toggle, not cumulative)
- All filters combinable simultaneously

### UI Layout
- Top toolbar: "Beacon" text left-aligned, filter controls center/right, map style toggle right
- Map: 100% remaining viewport below toolbar
- Detail cards: floating overlays positioned near the interaction point or sliding in from edge
- Minimum viewport: 1024px width (tablet landscape). Below that, full-screen "please open on a larger screen" message replaces the app entirely.

## Testing Decisions

Tests should verify external behavior and data correctness, not implementation internals. A good test for this project asserts that given specific input data, the correct output or UI state is produced — not how Mapbox renders pixels or which internal methods were called.

### Data Ingestion Scripts
- Unit tests for each fetcher and the GeoJSON builder
- Census fetcher: given a mocked Census API response, outputs correctly structured tract data with expected fields and valid FIPS codes
- Facility fetcher: given a sample DPH Excel file, outputs correctly parsed facility records with valid addresses
- GeoJSON builder: given sample tract + facility data, outputs valid GeoJSON with correct properties, and spatial join (65+ within radius) produces accurate counts against known test geometries
- Orchestrator: given mocked fetchers, runs the full pipeline and produces expected output files

### Angular Unit Tests
- Filter toolbar: filter change events emit correct values, default state is correct (65+ selected)
- Population layer service: filter state changes produce correct Mapbox style expressions
- Facility layer service: radius toggle produces correct circle geometries, population-within-radius calculation returns expected values for test data
- Detail panel: renders correct content for tract data vs. facility data
- Auth guard: redirects to password prompt when no session, passes through when authenticated
- Responsive gate: shows/hides based on viewport width

### Playwright E2E Tests
- App loads and displays password prompt
- Entering correct password shows the map
- Entering wrong password stays on the prompt
- Map renders and shows Massachusetts (check for Mapbox canvas element)
- Changing age filter updates visible content (verify filter UI state changes)
- Clicking a facility pin opens a detail card with expected content
- Toggling dark/light mode switches the map style
- Below 1024px viewport, "open on desktop" message is shown
- Filter controls are visible and interactive in the toolbar

Mapbox GL rendering internals (tile loading, WebGL layer painting, choropleth color accuracy) are explicitly out of scope for testing.

## Out of Scope

- **Real estate data layer** (Zillow ZHVI, commercial listings, $/sqft) — deferred to v2
- **Gap analysis engine with scored rankings** — the visual radius rings tell the gap story for MVP; automated scoring and top-5 rankings are v2
- **Site feasibility calculator / financial projections** — Wave 2 per existing plan docs
- **Scenario modeler / what-if tool** — Wave 2
- **Scheduled/automated data refresh pipeline** — scripts are designed for it, but MVP is manual run
- **Azure Blob Storage for data files** — MVP commits GeoJSON to repo; migration planned for later
- **Mobile or small-screen responsive design** — minimum 1024px, gate below that
- **User accounts, roles, or per-person expiring tokens** — simple password gate only
- **Reuse for other care verticals** (hospice, group adult daycare) — architecture supports it via facility-type parameterization, but only adult daycare data is ingested for MVP
- **PDF/print export** of analysis
- **Custom facility data entry** (manually adding unlicensed or planned facilities)

## Further Notes

- The framework is designed to be reusable for other care verticals. The data ingestion scripts accept a facility type concept, and the same pipeline can be re-run with hospice or group adult daycare registry data to produce new layers. This is a selling point for the demo but not built out in MVP.
- The fixed MassHealth reimbursement rate of $156/day means revenue is location-independent — the variable is cost. This economic reality should be kept in mind for any future scoring or feasibility features.
- MA regulatory constants that inform future features: 50 sq ft per participant (105 CMR 158.045), staffing ratio 1:6 basic care / 1:4 complex care (105 CMR 158.032).
- The top 10 ethnicity/language groups will be determined empirically during data ingestion by ranking Census ACS language data for MA's 65+ population. The specific groups listed in this PRD are estimates based on known MA demographics.
- The Census ACS 5-year estimates update annually (December). MA DPH facility list updates periodically. Neither requires frequent refresh — manual re-run of ingestion scripts is sufficient for the foreseeable future.
- Target demo timeline: 4 days. Day 1: scaffolding + data pipeline. Day 2: population heatmap with filters. Day 3: facility pins + radius rings + spatial stats. Day 4: polish + auth + deploy.

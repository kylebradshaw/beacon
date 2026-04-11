# Plan: Beacon MVP — Adult Daycare Market Opportunity Tool

> Source PRD: `.claude/prd/beacon-mvp.md`

## Architectural decisions

Durable decisions that apply across all phases:

- **Stack**: Angular 21 + TypeScript (entire codebase), Mapbox GL JS via `ngx-mapbox-gl`
- **Data pipeline**: TypeScript scripts run via `tsx` in a `scripts/` directory. Single entry point (`scripts/ingest.ts`) orchestrates all data fetching and transformation. Output is static GeoJSON files committed to `src/assets/data/`.
- **Data sources**: Census ACS API (population, ethnicity/language, income by tract), MA DPH licensed facility Excel (adult daycare locations), Census TIGER/Line shapefiles (tract geometry). All free.
- **Geospatial**: Turf.js for distance calculations, radius circles, point-in-polygon, and spatial joins. `shpjs` or `shapefile` for parsing TIGER/Line shapefiles.
- **Map configuration**: Mapbox `dark-v11` and `light-v11` styles. Initial view centered on Massachusetts at a zoom level showing the full state. Population layer is a choropleth (fill) on census tracts. Facility layer is point markers with optional circle polygons for radius rings.
- **Map Core service**: A single Angular service owns the Mapbox instance. All other modules interact with the map through this service — never touching Mapbox GL JS directly.
- **Hosting**: Azure Static Web Apps (free tier), deployed via GitHub Actions on push to `main`.
- **Auth**: Azure Function validates a password from an environment variable. Angular route guard redirects unauthenticated users to a full-screen password prompt.
- **Responsive**: Minimum viewport width 1024px. Below that, a full-screen "open on desktop" message replaces the entire app.
- **UI layout**: Top horizontal toolbar ("Beacon" wordmark left, filters center/right, toggles right). Full-bleed Mapbox map fills the remaining viewport. Detail cards float over the map on interaction.
- **Environment variables**: `CENSUS_API_KEY` (Census Bureau API key), `MAPBOX_TOKEN` (Mapbox access token), `AUTH_PASSWORD` (password gate secret). Ingestion scripts read from `.env`. Angular app receives Mapbox token at build time via `environment.ts`. Azure Function reads `AUTH_PASSWORD` from app settings.
- **Testing**: Unit tests for data ingestion scripts (vitest or jest). Angular unit tests (Karma/Jest as configured by Angular CLI). Playwright E2E for critical user flows. No Mapbox rendering tests.

---

## Phase 1: Scaffold + Map on Azure

**User stories**: 17, 19

### What to build

Create the Angular 21 project, integrate Mapbox GL JS, and deploy to Azure Static Web Apps via GitHub Actions. The app renders a full-screen Mapbox map centered on Massachusetts with a top toolbar showing "Beacon" as a text wordmark. No data layers yet — just a working map on a live URL, proving the full build-deploy pipeline end to end.

### Acceptance criteria

- [ ] Angular 21 project created with TypeScript strict mode
- [ ] Mapbox GL JS integrated via `ngx-mapbox-gl`, rendering a map centered on Massachusetts at an appropriate zoom level
- [ ] Top toolbar component in place with "Beacon" text wordmark left-aligned
- [ ] Map fills the full viewport below the toolbar
- [ ] Mapbox access token configured via environment variable (not hardcoded)
- [ ] GitHub Actions workflow builds the Angular app and deploys to Azure Static Web Apps on push to `main`
- [ ] Live URL serves the app and displays the map
- [ ] `scripts/` directory created with a placeholder `ingest.ts` entry point
- [ ] Project README or CLAUDE.md updated with build/run/deploy commands

<promise>NO MORE TASKS</promise>

---

## Phase 2: Census Data Pipeline + Basic Choropleth

**User stories**: 1, 12, 16

### What to build

Build the TypeScript data ingestion scripts that pull Census ACS 5-year estimate data for all Massachusetts census tracts: 65+ population counts, ethnicity/language distribution (top 10 groups), and income brackets. Join population data to TIGER/Line tract geometries. Output GeoJSON files to `src/assets/data/`. The Angular app loads the tract GeoJSON and renders a choropleth layer showing total 65+ population density by census tract — darker fill = higher concentration. Default view on page load.

### Acceptance criteria

- [ ] Census fetcher script calls the ACS API and retrieves tract-level data for MA: age breakdown (columns for 55+ through 85+ in the brackets defined by the PRD), ethnicity/language counts for top 10 groups, and income distribution
- [ ] GeoJSON builder script joins Census population data to TIGER/Line tract geometries by FIPS code, outputting a single valid GeoJSON file with all demographic properties per tract
- [ ] `npx tsx scripts/ingest.ts` runs the full pipeline end to end with no manual steps (given env vars are set)
- [ ] Angular app loads the tract GeoJSON and renders a choropleth fill layer colored by total 65+ population density
- [ ] Choropleth is visible on the dark map style with a legible color ramp
- [ ] The 65+ heatmap is the default view on page load (no filter interaction required)
- [ ] Unit tests for census fetcher: given mocked API responses, outputs correctly structured tract data with valid FIPS codes and expected numeric fields
- [ ] Unit tests for GeoJSON builder: given sample tract data + geometry, outputs valid GeoJSON with correct properties joined

<promise>NO MORE TASKS</promise>.


---

## Phase 3: Population Filters

**User stories**: 2, 3, 4, 11, 13, 20

### What to build

Add filter controls to the top toolbar that re-paint the choropleth in real time. Three filter groups: age bracket selector (55+, 60+, 65+ default, 70+, 75+, 80+, 85+), ethnicity/language selector (top 10 groups determined from Census data), and income bracket selector (5 levels: 2 below median, at median, 2 above median). Changing any filter immediately updates the Mapbox fill-color expression to reflect the filtered subpopulation. Filters are combinable — selecting "75+ Vietnamese below median income" paints only that intersection.

### Acceptance criteria

- [ ] Age bracket selector in the toolbar with options: 55+, 60+, 65+ (selected by default), 70+, 75+, 80+, 85+
- [ ] Ethnicity/language selector with top 10 groups (populated from the ingested Census data)
- [ ] Income bracket selector with 5 levels relative to median
- [ ] Changing any filter re-paints the choropleth immediately (no page reload, no visible delay on typical hardware)
- [ ] All three filters are combinable — the map shows the intersection of all active filters
- [ ] Clearing ethnicity or income filter reverts to showing total population for the selected age bracket
- [ ] Filter controls are laid out horizontally in the toolbar, not overflowing or clipping at 1024px width
- [ ] Angular unit tests for filter state management: verify that filter changes produce the correct Mapbox style expressions
- [ ] Angular unit tests for toolbar component: verify default state, event emission on change
- [ ] Playwright E2E test: changing the age filter updates the toolbar UI state

<promise>NO MORE TASKS</promise>.

---

## Phase 4: Tract Detail Interaction

**User stories**: 9

### What to build

Clicking or hovering over a census tract on the map opens a floating detail card showing the full demographic breakdown for that tract: population counts by age bracket, top ethnicity/language groups with counts, and income distribution. The card is positioned as a floating overlay on the map, appearing near the interaction point or sliding in from the edge. The card updates when a different tract is selected and dismisses when clicking elsewhere on the map.

### Acceptance criteria

- [ ] Hovering over a tract highlights it visually (border or fill change)
- [ ] Clicking a tract opens a floating detail card overlay on the map
- [ ] Detail card displays: tract identifier/area name, total population, 65+ population count, age distribution across all brackets, top ethnicity/language groups with counts, income bracket distribution
- [ ] Detail card updates when clicking a different tract
- [ ] Detail card dismisses when clicking on the map outside a tract or clicking a close button
- [ ] Detail card content reflects the raw tract data (not filtered values) so the user sees the full picture regardless of active filters
- [ ] Angular unit tests for detail panel component: renders correct content given tract data input
- [ ] Playwright E2E test: clicking a tract area shows a detail panel with demographic content

<promise>NO MORE TASKS</promise>.


---

## Phase 5: Facility Layer — Pipeline, Pins, Radius Rings + Spatial Stats

**User stories**: 5, 6, 7, 8, 16, 18

### What to build

Build the facility data ingestion script that parses the MA DPH licensed facility Excel file, extracts adult daycare facilities (name, address, capacity), geocodes addresses to lat/lng, and computes the 65+ population within 5, 10, and 15 mile radii using a spatial join against the tract population data. Output facility GeoJSON to `src/assets/data/`. The Angular app renders facility pins on the map. Clicking a pin shows a popup card with facility name, address, capacity, and 65+ population within the selected radius. A toggle control in the toolbar lets the user switch between 5, 10, and 15 mile radius rings drawn around each facility, visually showing coverage and gaps.

### Acceptance criteria

- [ ] Facility fetcher script parses the DPH Excel file and extracts adult daycare facility records (name, address, capacity)
- [ ] Addresses are geocoded to lat/lng coordinates
- [ ] For each facility, the 65+ population within 5, 10, and 15 miles is pre-computed via spatial join (Turf.js point-in-polygon or distance calculation against tract centroids) and stored as properties in the GeoJSON
- [ ] `npx tsx scripts/ingest.ts` now runs both census and facility pipelines in sequence
- [ ] Angular app renders facility pins on the map alongside the population choropleth
- [ ] Clicking a facility pin shows a popup card: facility name, address, capacity, 65+ population within the currently selected radius
- [ ] Toolbar includes a radius toggle (5mi / 10mi / 15mi) that draws circle rings around all facilities at the selected distance
- [ ] Radius rings are visually distinct from the choropleth layer (semi-transparent, border-styled)
- [ ] Radius rings and population heatmap are visible simultaneously, telling the coverage gap story
- [ ] Unit tests for facility fetcher: given sample Excel data, outputs correctly parsed facility records
- [ ] Unit tests for spatial join: given known facility coordinates and tract geometries, computes correct 65+ within radius counts
- [ ] Playwright E2E test: facility pins are visible on the map, clicking a pin shows a detail card

<promise>NO MORE TASKS</promise>.

---

## Phase 6: Dark/Light Toggle + Responsive Gate + Password Gate

**User stories**: 10, 14, 15

### What to build

Three finishing features that make the app demo-ready. (1) A toggle in the toolbar to switch between Mapbox dark and light map styles, preserving all data layers and filter state across the switch. Layer colors must be legible on both backgrounds. (2) A responsive gate that checks viewport width on load and resize — below 1024px, the entire app is replaced by a centered "please open on a larger screen" message. (3) A password gate: an Azure Function endpoint that checks a submitted password against an environment variable and sets a session cookie; an Angular route guard that redirects to a full-screen password prompt if no valid session exists.

### Acceptance criteria

- [ ] Dark/light toggle in the toolbar switches the Mapbox base style
- [ ] All data layers (choropleth, facility pins, radius rings) persist and remain correctly styled after a style switch
- [ ] Choropleth color ramp is legible on both dark and light backgrounds
- [ ] Below 1024px viewport width, a full-screen "please open on a larger screen" message replaces the app
- [ ] Above 1024px, the app renders normally
- [ ] Resizing the browser across the 1024px threshold toggles between the gate and the app
- [ ] Azure Function endpoint accepts a password, validates against env var, returns a session token or cookie
- [ ] Angular route guard checks for valid session — redirects to password prompt if missing
- [ ] Full-screen password prompt accepts input and authenticates against the Azure Function
- [ ] Incorrect password shows an error message and stays on the prompt
- [ ] Correct password redirects to the map application
- [ ] Playwright E2E test: app shows password prompt, correct password reveals the map
- [ ] Playwright E2E test: incorrect password stays on the prompt with an error
- [ ] Playwright E2E test: narrow viewport shows the "open on desktop" message
- [ ] Playwright E2E test: toggling dark/light mode changes the map appearance

<promise>NO MORE TASKS</promise>.

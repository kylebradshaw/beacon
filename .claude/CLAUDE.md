# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Beacon** is a market opportunity analysis tool for Dioun Health, a healthcare company expanding adult daycare operations in Massachusetts. The tool identifies underserved areas for new facility placement by overlaying licensed facility locations against 65+ population density, demographic data, and real estate costs.

The client recently acquired Golden Way in Waltham (30 beds, capacity for 60). The framework is designed to be reusable for other care verticals (hospice, group adult daycare) by swapping facility registry data.

## Key Domain Constants

- **MassHealth reimbursement rate:** $156/day (fixed, location-independent)
- **Operating days:** ~250/year (Mon–Fri minus holidays)
- **MA space requirement:** 50 sq ft per participant (105 CMR 158.045)
- **MA staffing ratio:** 1:6 basic care, 1:4 complex care (105 CMR 158.032)

## Runtime switches

`src/app/beacon.config.ts` is the one place to turn data points on or off. It has no Angular imports, so the app (through `BEACON_CONFIG_TOKEN` in `src/app/beacon-config.token.ts`) and the e2e specs both read it. Tests override the token instead of editing the file.

- `dataPoints.ethnicity` (off): the Race / Ethnicity filter, its choropleth, and its legend title. The `race_*` tract properties are still ingested.
- `states.disabled` (`['tn']`): states treated as unloaded even when their artifacts exist. `loadedStateKeys()` in both registries applies it, so `LOADED_STATE_KEYS`, the lazy per-state loaders (`isStateLoaded`), `build-tiles`, and `build-manifest` all honor it. Remove a key, then run `build:manifest` and `build:tiles`, to bring a state back without re-ingesting. See `.claude/plan/illinois-parity-and-tn-toggle.md`.

## Planned Architecture

**Status:** Pre-code — planning documents exist in `.claude/plan/`.

### Data Pipeline (Python)
- Census ACS data via `censusdis` library (65+ population, language, ethnicity by tract)
- MA DPH licensed facility list (Excel download, geocoded to lat/lng)
- NPI Registry API as supplement for facility data
- Zillow ZHVI + Census median rent as real estate cost proxies
- LoopNet/Crexi scraping for commercial listings in top opportunity zones
- All data output as static GeoJSON files (no database in wave 1)

### Frontend (Web)
- pnpm for package management
- Angular 21 framework (component-based, good for complex state)
- Interactive map dashboard using Leaflet or Mapbox
- Layers: facility pins, 65+ population choropleth, demographic overlays, gap zones, commercial listings
- Site feasibility calculator with adjustable parameters (bed count, care mix, occupancy, lease rate)
- Opportunity comparison table ranking top expansion locations

### Gap Analysis Engine
- Per census tract: distance to nearest licensed adult daycare
- Configurable radius thresholds (5/10/15 mi)
- Scoring: 65+ density, competitor distance, demographic alignment, area cost
- Accepts a "facility type" parameter for reuse across care verticals

## Implementation Waves

- **Wave 1:** Data ingestion, facility map, population heatmap, demographic layers, gap analysis, top 5 opportunities (see `.claude/plan/wave-1-*.md`)
- **Wave 2:** Commercial RE data, site feasibility calculator, financial projections, scenario modeler (see `.claude/plan/wave-2-*.md`)

## Data Sources & API Keys

- Census API key: REDACTED_CENSUS_API_KEY REDACTED_EMAIL https://api.census.gov/data/
- MA DPH facility list: https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities
- NPI Registry API: https://npiregistry.cms.hhs.gov/api-page (free, no key)
- Zillow ZHVI: https://www.zillow.com/research/data/ (free CSV download)
- RentCast API: https://www.rentcast.io/api (free tier: 50 calls/month)

## Known accepted risks

### xlsx@0.18.5 — 2 high-severity advisories (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9)
Prototype pollution + ReDoS in SheetJS. SheetJS pulled the package from npm in 2023, so the patched 0.20.x versions are only on their CDN — `pnpm audit` cannot resolve a fix from the registry. **Accepted** because:
- xlsx parses exactly one input: the MA DPH facility list downloaded in CI from mass.gov. Not user-supplied, not network-reachable at runtime.
- The package is used only in `scripts/facility-fetcher.ts` (ingest pipeline, not the shipped Angular bundle).
- Migration alternatives (exceljs refactor, @e965/xlsx fork, SheetJS CDN tarball pin) were evaluated; none improved real risk enough to justify the work right now.

Revisit if: xlsx starts parsing any non-DPH input, or if SheetJS publishes a non-CDN fix, or if a new advisory raises severity to critical.

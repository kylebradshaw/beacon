# Beacon Glossary

Shared vocabulary so we mean the same thing when we say it. When in doubt, prefer these names in conversation, commits, and code.

---

## Domain

- **Facility** — A licensed adult daycare site. Sourced from MA DPH list (`source: 'dph'`) or NPI Registry (`source: 'npi'`). Has `lat`/`lng`, `capacity`, address. Not the same as a "center" or "location" — say **facility**.
- **Golden Way** — The client's acquired facility in Waltham (30 beds, expandable to 60). The anchor site.
- **Tract** — A U.S. Census tract. The atomic geographic unit for all demographic/population analysis. Identified by **GEOID** (11-digit FIPS). Not "zone," not "area," not "region."
- **Gap / Gap Zone** — A tract that is underserved: high 65+ density, far from the nearest facility. Output of the gap analysis engine.
- **Opportunity** — A ranked gap zone being evaluated as a potential expansion site. "Top 5 opportunities" = top-ranked gaps.
- **65+** — Shorthand for the population aged 65 and older. The primary target demographic. In code: `pop65plus`.
- **Care mix** — Ratio of basic-care to complex-care participants. Drives staffing ratio (1:6 vs 1:4) per 105 CMR 158.032.
- **Capacity** — Licensed participant count for a facility. Distinct from **occupancy** (actual daily attendance).
- **Reimbursement** — MassHealth pays **$156/day** per participant. Fixed, statewide.

## Data / Code

- **GEOID** — 11-digit Census tract ID (`state + county + tract`). Primary key for tracts. Always lowercase `geoid` in code.
- **pop65plus** — Population aged 65+. Canonical field name. Variants (`pop55plus`…`pop85plus`) follow the same pattern. Never `seniors`, `elderly`, `age65`.
- **pop65plusDensity** — 65+ per square mile of land area. Derived from `areaLandSqMi`.
- **pop65plus_5mi / _10mi / _15mi** — Aggregate 65+ population within N miles of a facility. Used for facility catchment scoring.
- **FlatTractProperties** — Flattened (underscore-separated) GeoJSON feature properties for tracts. Source of truth is the nested `CensusTractData`; flat form exists because GeoJSON properties can't be nested for Mapbox/Leaflet filter expressions.
- **FlatFacilityProperties** — Same pattern for facility features.
- **areaLand / areaLandSqMi** — Census land area (excludes water). Always use land area for density, never total area.
- **dph / npi** — The two facility data sources. `source: 'dph'` is authoritative for licensing; `npi` supplements.

## App Areas

- **Ingest** — The `scripts/` pipeline (`ingest.ts` + fetchers + builders). Produces static GeoJSON under `public/`. Run offline; no runtime DB.
- **Map** — `src/app/map/`. Leaflet-based dashboard. Hosts layer services (`population-layer`, `facility-layer`) and detail panels (`tract-detail`, `facility-detail`).
- **Filters** — `src/app/filters/`. Shared filter state (age band, radius, demographic overlays) consumed by layer services.
- **Toolbar** — `src/app/toolbar/`. Top-of-screen controls that drive the filter service.
- **Auth / Gate** — Password gate (Azure Function + `src/app/auth/`). Not real auth — a shared-secret gate to keep the preview private.

## Waves

- **Wave 1** — Data ingestion, map, heatmap, gap analysis, top 5 opportunities. (Current.)
- **Wave 2** — Commercial real estate data, feasibility calculator, financial projections, scenario modeler.

## Style Conventions

- TypeScript fields: `camelCase` in nested shapes, `snake_case_withUnderscores` only for flattened GeoJSON properties where the underscore separates a namespace from a field (e.g. `age_pop65plus`, `pop65plus_10mi`).
- Angular: feature folders (`map/`, `filters/`, `toolbar/`) with co-located `.ts` / `.html` / `.scss` / `.spec.ts`. Services named `*.service.ts`.
- Radii are in **miles**, distances in **miles**, areas in **sq mi**. Never mix with km.

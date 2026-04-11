# Beacon

## Data ingestion

The ingestion pipeline (`scripts/ingest.ts`, runnable via `pnpm ingest`) fetches Census ACS tract data + TIGER/Line geometry, parses the MA DPH facility Excel, queries the NPI Registry, geocodes every facility, and writes two static GeoJSON files consumed by the Angular app:

- `src/assets/data/ma-tracts.geojson`
- `src/assets/data/ma-facilities.geojson`

### Required inputs

1. **Census API key** — set `CENSUS_API_KEY` in `.env` (see `.env.example`). Free from https://api.census.gov/data/key_signup.html.
2. **DPH licensed facility list** — manually downloaded:
   1. Go to https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities
   2. Download the **"Licensed or Certified Health Care Facility/Agency Listing"** Excel (it covers all licensed facility types, including Adult Day Health).
   3. Save it to `data/dph-facilities.xlsx` (create the `data/` directory if needed — it's gitignored).

   Without this file, `pnpm ingest` hard-fails with an explanatory error. The NPI Registry (the supplemental facility source) does not publish licensed capacity, so an NPI-only dataset leaves the Capacity UI and site-feasibility calculator meaningless. To proceed NPI-only anyway for a quick demo, set `BEACON_ALLOW_NPI_ONLY=1`.

### Running the pipeline

```bash
pnpm install
pnpm ingest
```

The run takes several minutes end-to-end, most of it waiting on the Census Geocoder (one sequential HTTP call per facility). It needs outbound network access to:

- `api.census.gov` — ACS tract data
- `www2.census.gov` — TIGER/Line tract geometry
- `geocoding.geo.census.gov` — address → lat/lng
- `npiregistry.cms.hhs.gov` — supplemental facility list

Rerun `pnpm ingest` any time the DPH Excel is refreshed or the Census vintage changes.

## CLAUDE

`docker sandbox run claude .`

`chmod +x once.sh`

`./ralph/once.sh "./plans/admin-analytics-plan.md ./prd/admin-analytics-prd.md"`

`./ralph/afk.sh "./plans/beacon-mvp.md ./prd/beacon-mvp.md" 20`

## RESOURCES

- <https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities> — DPH facility list (manual download)

# DATA SOURCES

- api.census.gov — ACS tract data
- www2.census.gov — TIGER/Line tract geometry
- geocoding.geo.census.gov — address → lat/lng
- npiregistry.cms.hhs.gov — supplemental facility list
- https://data.cms.gov/provider-data/dataset/6jpm-sxkc — CMS provider data
- https://data.cms.gov/summary-statistics-on-use-and-payments/medicare-geographic-comparisons/medicare-geographic-variation-by-national-state-county — Medicare geographic variation
- https://data.cms.gov/provider-summary-by-type-of-service/medicare-physician-other-practitioners/medicare-physician-other-practitioners-by-provider — Medicare physician-by-provider
- https://data.cms.gov/provider-data/dataset/mj5m-pzi6 — Doctors and Clinicians National Downloadable File (Care Compare / PDC)

```bash
> $ du -sh * | sort -h                                                                                                                                                                                                          [±doctors ●●(✹)]
128K	licensed-clinic-services-mar-2026.xlsx
284K	dph-facilities.xlsx
284K	healthcare-facilities-march-2026.xlsx
 12M	cms-home-health-providers.csv
 50M	cms-geographic-variation-state-county.csv
472M	cms-medicare-physician-by-provider.csv
678M	cms-doctors-and-clinicians.csv
```

## DOCTOR DATA

Here's how to procure each piece. Both CMS files are free public datasets on
  data.cms.gov; both APIs are free and keyless.

  1. data/cms-medicare-physician-by-provider.csv

  Source: CMS — Medicare Physician & Other Practitioners — by Provider (Public
  Use File)

  1. Open the dataset landing page:
  https://data.cms.gov/provider-summary-by-type-of-service/medicare-physician-other-practitioners/medicare-physician-other-practitioners-by-provider
  2. Pick the latest available calendar year (currently CY 2022 — released
  annually with ~2-year lag).
  3. Click Download → CSV. The file is ~1M rows / ~300 MB compressed.
  4. Save it to data/cms-medicare-physician-by-provider.csv (rename from
  whatever CMS gives you, e.g.
  Medicare_Physician_Other_Practitioners_by_Provider_2022.csv).

  The parser (scripts/physician-fetcher.ts:120) only needs Rndrng_NPI,
  Tot_Benes, Year — all standard columns. It honors CMS's small-cell
  suppression (cells of 1–10 → null with medicareSuppressed: true).

  2. data/cms-doctors-and-clinicians.csv

  Source: CMS — Doctors and Clinicians National Downloadable File (Care Compare
   / PDC)

  1. Open: https://data.cms.gov/provider-data/dataset/mj5m-pzi6
  2. Click Download → CSV (file is named DAC_NationalDownloadableFile.csv,
  ~2.5M rows).
  3. Save to data/cms-doctors-and-clinicians.csv.

  The parser tolerates column-name drift (CMS renames headers between
  releases), so just download whatever the current CSV is.

  3. Network access (no procurement — just allowlist)

  Both endpoints are public, no API key, no signup:
  - npiregistry.cms.hhs.gov — NPPES NPI Registry. Used to fetch physicians by
  taxonomy + state.
  - geocoding.geo.census.gov — Census Geocoder. Used to convert practice
  addresses to lat/lng.

  If you're behind a corporate proxy, allowlist those two hostnames. No
  headers/auth needed.

  Verify the smoke test

  Once both files are in data/ and you have outbound network:

  pnpm ingest --states ma --layers physicians

  Then check src/assets/data/ma-physicians.geojson — features should have
  non-null medicareBenes (or medicareSuppressed: true), acceptingNewMedicare,
  and graduationYear. Without those CSVs the pipeline still runs but those
  columns come through empty.

✻ Baked for 35s

※ recap: You're building the Geriatric Care Providers panel; Phase 2 (data
  layer) is committed but no doctor UI is wired yet. Next: download the two CMS
   CSVs into data/ so the ingestion smoke test joins real Medicare bene and
  accepting-new-patients fields, then start Phase 3 panel UI. (disable recaps
  in /config)

## ILLINOIS ADULT DAY SERVICE SITES

- Source: Illinois Department on Aging Provider Profile Search, <https://webapps.illinois.gov/AGE/ProviderProfileSearch/Search>
- Method: scraped with `pnpm scrape:il` (`scripts/il-idoa-scraper.ts`). The script posts the Advanced Search form for service "Adult Day Service" once per county, splits Cook County by township and Chicago ZIP, then reads each provider detail page for its site addresses.
- Output: `data/manual-licensure/il.csv`, read by the `manual` ingest adapter.
- Pulled: 2026-11-09. Rows: 47 sites from 69 unique providers (21 providers list no site and are dropped).
- Capacity is blank. IDoA does not publish it. A FOIA request to IDoA for the certified provider list with capacity is the route to it (not filed yet). Ingest adds a data-quality warning while capacity is blank.
- Coverage: IDoA lists providers certified for the Community Care Program (CCP). Private-pay sites outside CCP are probably missing (not verified). About 70 counties, including Sangamon (Springfield), return no adult day providers.
- Search results list providers that serve a county, not sites located in it. Duplicate organizations (title case and ALL CAPS records) are merged on normalized name, street and ZIP.

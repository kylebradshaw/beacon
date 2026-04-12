# Wave 1: Data Sources & Ingestion Approaches

How to get population, facility, demographic, and real estate data into the project.

---

## 1. Adult Daycare Facility Locations (Massachusetts)

### Approach A: MA DPH Licensed Facility List (Best first option)
- **Source:** Mass.gov Division of Health Care Facility Licensure and Certification
- **URL:** https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities
- **Format:** Downloadable Excel spreadsheet of all licensed/certified health care facilities, including Adult Day Health programs with capacity info.
- **How to ingest:** Download the Excel file, filter to "Adult Day Health" facility type, extract name/address/capacity. Geocode addresses to lat/lng using a geocoding API (Google Maps, Census Geocoder, or Nominatim).
- **Cost:** Free.
- **Freshness:** Updated periodically by DPH.

### Approach B: NPPES / NPI Registry (Federal supplement)
- **Source:** CMS National Plan and Provider Enumeration System
- **URL:** https://npiregistry.cms.hhs.gov/api-page
- **Format:** REST API (free, no key required) or bulk CSV download from https://download.cms.gov/nppes/NPI_Files.html
- **How to ingest:** Query the NPI API by taxonomy code for adult day care providers in MA, or download the full NPI file and filter by taxonomy + state. Returns provider name, address, and NPI number.
- **Cost:** Free.
- **Limitation:** Not all adult day programs may have NPIs; better as a supplement to the DPH list.

### Approach C: MassHealth Provider Directory
- **Source:** Adult Day Health Manual for MassHealth Providers, Appendix A
- **URL:** https://www.mass.gov/lists/adult-day-health-manual-for-masshealth-providers
- **How to ingest:** Download the manual PDF, extract the directory from Appendix A (may require PDF parsing or manual entry).
- **Cost:** Free.
- **Limitation:** Only MassHealth-enrolled providers, may not cover private-pay-only facilities.
- masshealth is medicaid for massachusetts, for other states, there is a masshealth equivalent. identifying which providers are medicaid vs private pay is important because the client is a medicaid provider, so they want to know about their direct competitors (other medicaid providers) but also the broader competitive landscape (private pay providers who might be capturing market share or could be converted to medicaid).

### Approach D: Web Scraping (Fallback)
- If no clean downloadable list exists, scrape the MA DPH facility search tool or directories like caring.com / genworth.com that list adult day programs by state.
- **How to ingest:** Python + BeautifulSoup or Playwright, then geocode results.
- **Cost:** Free but brittle.

**Recommended path:** Start with Approach A (DPH Excel download). Supplement with Approach B (NPI API) to catch any gaps. Use Approach C only if the others miss MassHealth-specific providers.

---

## 2. Population 65+ by Geography (Census Tract / Zip Code)

### Approach A: Census Bureau API + Python Library (Recommended)
- **Source:** American Community Survey (ACS) 5-Year Estimates
- **Tables:** B01001 (Sex by Age) — columns B01001_020E through B01001_025E (male 65+) and B01001_044E through B01001_049E (female 65+)
- **Geography:** Census tract level for MA (FIPS state code 25)
- **Python libraries (pick one):**
  - **`census`** (PyPI: `pip install census`) — lightweight wrapper, well-maintained. Requires a free Census API key from https://api.census.gov/data/key_signup.html
  - **`censusdis`** (PyPI: `pip install censusdis`) — newer, more Pythonic, built-in GeoDataFrame support with geometry for mapping. Recommended if we want to go straight to maps.
  - **`cenpy`** — partially deprecated, not recommended for new work.
- **How to ingest:** Request API key (instant). Write a Python script that pulls B01001 age columns for all tracts in MA, sums 65+ columns, outputs GeoJSON with tract geometry + population count.
- **Cost:** Free. API key is free and instant.
- **Freshness:** ACS 5-year estimates updated annually (latest: 2020-2024).

### Approach B: data.census.gov Manual Download
- **URL:** https://data.census.gov
- **How:** Search for table B01001, filter to MA, select tract-level geography, download CSV.
- **Cost:** Free.
- **Limitation:** Manual process, no geometry included (would need a separate TIGER/Line shapefile download to map it).

### Approach C: Census Reporter (Quick exploration)
- **URL:** https://censusreporter.org
- **How:** Search for age tables by geography. Good for quick lookups and embeddable visualizations, but not ideal for bulk data ingestion.
- **Cost:** Free.

**Recommended path:** Approach A with the `censusdis` library. It gives us tract-level data + geometry in one call, ready for mapping.

---

## 3. Language & Ethnicity Demographics (65+ Cross-tab)

### Approach A: ACS Detailed Tables via API (Best option)
- **Tables:**
  - **B16001** — Language Spoken at Home by Ability to Speak English (population 5+). Gives counts for Vietnamese, Portuguese, Spanish, Chinese, etc. by tract.
  - **C16001** — Collapsed version of the same, available at tract level.
  - **B03001** — Hispanic or Latino Origin by Specific Origin
  - **B02001** — Race
- **Limitation:** These tables are NOT cross-tabbed with age (65+). Language/ethnicity data is for all ages. To get 65+ language data specifically, you need PUMS microdata.
- **How to ingest:** Same Census API + Python library as above. Pull alongside the age data.
- **Cost:** Free.

### Approach B: ACS PUMS Microdata (For precise 65+ x language cross-tab)
- **Source:** ACS Public Use Microdata Sample
- **URL:** https://www.census.gov/programs-surveys/acs/microdata.html
- **How:** Download PUMS files for MA, filter to age 65+, tabulate by language spoken at home. Gives exact 65+ x language counts.
- **Geography limitation:** PUMS is only available at the PUMA level (Public Use Microdata Areas, ~100K+ population), not census tract. You'd need to apportion PUMA-level language ratios down to tracts using tract-level total 65+ counts as weights.
- **How to ingest:** Python + pandas. Download the MA PUMS CSV, filter/aggregate.
- **Cost:** Free.

### Approach C: Proxy Approach (Pragmatic shortcut)
- Pull tract-level language data (B16001, all ages) and tract-level 65+ population (B01001) separately. Assume the language distribution of the 65+ population roughly mirrors the overall tract language distribution. Not perfect, but fast and usually directionally correct for areas with strong ethnic clusters (Quincy Vietnamese, Marlborough Portuguese).
- **How to ingest:** Two API calls, joined in pandas.
- **Cost:** Free.

**Recommended path:** Start with Approach C (proxy) for the initial ballpark. If the client wants precision later, add Approach B (PUMS) in a future wave.

---

## 4. Commercial Real Estate Costs

### Approach A: Census Bureau Median Rent as Proxy (Free, fast)
- **Table:** B25064 (Median Gross Rent) or B25077 (Median Home Value) by tract/zip.
- **How to ingest:** Same Census API pipeline. Not commercial RE, but gives a relative cost-of-area signal.
- **Cost:** Free.
- **Limitation:** Residential, not commercial. Directionally useful for comparing areas.

### Approach B: Zillow / Redfin Data (Free-ish)
- **Zillow Home Value Index (ZHVI):** Downloadable CSV at zip code level from https://www.zillow.com/research/data/
- **Redfin Data Center:** Similar downloadable data.
- **How to ingest:** Download CSV, join to zip codes in our dataset.
- **Cost:** Free for research/non-commercial use.
- **Limitation:** Residential focused. Useful as a cost proxy but not directly commercial lease rates.

### Approach C: RentCast API (Free tier available)
- **URL:** https://www.rentcast.io/api
- **What:** Property and rental market data by zip code, including market averages.
- **Free tier:** 50 API calls/month.
- **How to ingest:** REST API calls per zip code for the top opportunity areas.
- **Cost:** Free tier for limited use; paid plans start at ~$40/mo.
- **Limitation:** Primarily residential rental data.

### Approach D: LoopNet / CoStar (Gold standard, expensive)
- **What:** Actual commercial lease rates, available properties, market analytics.
- **How:** CoStar requires an enterprise subscription ($$$). LoopNet has a public-facing site that could be scraped for listing prices.
- **Cost:** CoStar is $1000+/mo. LoopNet scraping is free but fragile and possibly against TOS.
- **Limitation:** Cost/access barrier.

### Approach E: BLS or BEA Regional Price Data (Free)
- **Source:** Bureau of Labor Statistics Regional Price Parities or BEA GDP by county.
- **How to ingest:** Download CSV, join by county/metro area.
- **Cost:** Free.
- **Limitation:** Very coarse geography (metro/county level).

**Recommended path:** Start with Approach A (Census median rent as relative cost proxy) + Approach B (Zillow ZHVI zip-level download). For the top 5 opportunity locations identified by the gap analysis, manually look up LoopNet commercial listings to get real lease rates. This avoids paying for a commercial RE API for the "ballpark" deliverable.

---

## 5. Geographic Boundaries & Mapping

### Approach A: Census TIGER/Line Shapefiles (Free)
- **Source:** https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html
- **What:** Census tract, zip code, county boundaries as shapefiles or GeoJSON.
- **How to ingest:** Download MA tract shapefile, convert to GeoJSON with `geopandas`. Or use `censusdis` which bundles geometry automatically.
- **Cost:** Free.

### Approach B: Mapbox / Leaflet for Display
- **Mapbox:** Free tier up to 50K map loads/month. Better styling, geocoding built in.
- **Leaflet:** Fully free/open source. Lighter weight, pairs well with GeoJSON layers.
- **How to ingest:** Generate GeoJSON from the data pipeline, load as map layers.

**Recommended path:** Use `censusdis` for geometry + data in one shot. Display with Leaflet (free, no API key needed for basic maps) or Mapbox if we want polish.

---

## Summary: Recommended Stack

| Data Need | Source | Method | Cost |
|---|---|---|---|
| Adult daycare locations | MA DPH Excel + NPI API | Download + API | Free |
| 65+ population by tract | ACS 5-year via `censusdis` | Python API | Free |
| Language/ethnicity | ACS B16001 + proxy method | Python API | Free |
| Real estate costs | Census median rent + Zillow ZHVI | CSV download | Free |
| Top 5 commercial RE | LoopNet manual lookup | Manual | Free |
| Map boundaries | TIGER/Line via `censusdis` | Python API | Free |
| Map display | Leaflet or Mapbox | JS library | Free |

**Total cost for wave 1: $0** (all free data sources + free tier tools).

Only dependency: a free Census API key (instant signup).

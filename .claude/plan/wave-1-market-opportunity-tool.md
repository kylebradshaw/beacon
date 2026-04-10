# Wave 1: Adult Daycare Market Opportunity Analyzer — Massachusetts

## Synopsis

Dioun Health recently acquired Golden Way in Waltham (30 beds, capacity for 60). They want a data-driven tool to identify where to expand adult daycare operations in Massachusetts. The deliverable is an interactive analysis that overlays licensed adult daycare locations against 65+ population density, highlights underserved areas, and ranks expansion opportunities by demographic fit, proximity gaps, and real estate feasibility. The framework should be reusable for other care verticals (hospice, group adult daycare).

---

## What Needs to Be Built

### 1. Massachusetts Adult Daycare Registry Map
- **What:** Scrape or source the state registry of licensed adult daycare facilities in MA.
- **Output:** Geocoded dataset of all licensed adult daycare locations (name, address, lat/lng, capacity if available).
- **Data sources:** MA EOEA (Executive Office of Elder Affairs) licensed program list, possibly MassHealth provider directory.
- **Display:** Interactive map layer with facility pins.

### 2. 65+ Population Density Heatmap
- **What:** Census-level population data for residents aged 65+ across MA.
- **Output:** Choropleth or heatmap at the census tract or zip code level showing 65+ population concentration.
- **Data sources:** U.S. Census Bureau ACS (American Community Survey) 5-year estimates — Table B01001 (age/sex breakdown).
- **Display:** Map layer that can be toggled on/off alongside the daycare locations.

### 3. Demographic Segmentation Layer
- **What:** Nationality, ethnicity, and primary language spoken by the 65+ population.
- **Output:** Per-area breakdown of top languages/ethnicities (e.g., Vietnamese in Quincy, Portuguese in Marlborough).
- **Data sources:** ACS Tables B16001 (language spoken at home), B03001 (Hispanic origin), B02001 (race). Cross-tab with age where possible.
- **Display:** Color-coded or filterable overlay; tooltip/popup with demographic detail per area.

### 4. Gap Analysis Engine
- **What:** For each census tract / zip, calculate distance to the nearest licensed adult daycare. Identify areas where the 65+ population exceeds a threshold AND no facility exists within 5, 10, or 15 miles.
- **Output:** Ranked list of underserved zones with population counts, nearest facility distance, and demographic profile.
- **Parameters:** Configurable radius (5 / 10 / 15 mi), minimum population threshold.
- **Display:** Map highlight of gap zones; table/card view of top opportunities.

### 5. Top 5 Expansion Opportunities Report
- **What:** From the gap analysis, surface the top 5 locations worth opening a new facility.
- **Scoring factors:**
  - 65+ population density (higher = better)
  - Distance to nearest existing facility (farther = better)
  - Demographic alignment with Dioun's capabilities (language/cultural fit)
  - Real estate cost in the area (commercial lease rates or median commercial RE price)
- **Revenue context:** $156/day reimbursement rate is fixed regardless of location — so the variable is cost, not revenue. Lower cost areas with high demand = best margin.
- **Output:** Summary card per opportunity: location, population stats, nearest competitor distance, avg commercial RE cost, estimated daily census potential, rough margin estimate.

### 6. Real Estate Cost Layer
- **What:** Commercial real estate pricing data by area.
- **Data sources:** Zillow commercial data, LoopNet API, CoStar (if accessible), or Census Bureau median rent data as a proxy.
- **Display:** Overlay or included in the opportunity scoring.

---

## Technical Approach (Wave 1)

**Format:** Web-based interactive dashboard (likely Mapbox/Leaflet + a lightweight frontend).  
**Data pipeline:** Python scripts to pull Census ACS data (via `census` or `cenpy` library), geocode facilities, compute distances, and output GeoJSON.  
**Persistence:** Static JSON/GeoJSON files for wave 1 (no database needed yet).  
**Reusability goal:** The gap analysis engine should accept a "facility type" parameter so the same pipeline can be rerun for hospice, group adult daycare, etc. by swapping the facility registry data.

---

## Open Questions

- [ ] Can we get structured data from MA EOEA programmatically, or will it need to be scraped/manually compiled?
- [ ] Does Dioun have preferred areas or exclusion zones?
- [ ] What capacity assumptions for a new facility (30-bed like Golden Way, or 60-bed max)?
- [ ] Is there a target margin or max real estate budget per location?
- [ ] Timeline expectation — "ballpark before I leave" suggests a fast first pass is the priority.

---

## Success Criteria

A stakeholder can open the tool, see the map, and within minutes identify 3-5 areas in Massachusetts where opening an adult daycare makes demographic and financial sense — with enough data to start scouting real estate.

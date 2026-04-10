# Wave 2: Real Estate Feasibility & Financial Projections

Layers commercial real estate data and site-level financial modeling onto the Wave 1 gap analysis, so a stakeholder can go from "this area is underserved" to "here's what it would cost to open here."

---

## What This Wave Adds

For each top opportunity area identified in Wave 1, the tool should answer:
1. What commercial spaces are available or what do leases cost in this area?
2. How much space do we actually need for a 30-bed or 60-bed facility?
3. What are the annual operating costs (rent, staffing, overhead)?
4. At $156/day reimbursement, what occupancy rate do we need to break even?
5. What does the projected P&L look like at 70%, 80%, 90% occupancy?

---

## Parameters That Drive the Model

### A. Physical Space Requirements (MA-Specific)

Per [105 CMR 158.045](https://regulations.justia.com/states/massachusetts/105-cmr/title-105-cmr-158-000/section-158-045/):
- **50 sq ft per participant** minimum (participant area)
- Kitchen area used for activities: 50% of kitchen floor counts toward participant area
- Additional space needed: offices, restrooms, storage, therapy rooms, kitchen — typically adds 30-40% on top of participant area

| Facility Size | Participant Area | Total Estimated Footprint |
|---|---|---|
| 30-bed | 1,500 sq ft | ~2,200–2,500 sq ft |
| 60-bed | 3,000 sq ft | ~4,200–5,000 sq ft |

### B. Staffing Requirements (MA-Specific)

Per [105 CMR 158.032](https://www.law.cornell.edu/regulations/massachusetts/105-CMR-158-032):
- **Basic care:** 1 direct care staff per 6 participants
- **Complex care:** 1 direct care staff per 4 participants
- **Program Aides:** minimum 1 per 12 participants, supervised by licensed nursing staff
- **Required roles:** Program Director, RN, Activity Coordinator, plus aides

| Facility Size | Basic Care Staff | Complex Care Staff | Estimated Annual Payroll |
|---|---|---|---|
| 30-bed | 5 direct + admin | 7–8 direct + admin | ~$450K–$600K |
| 60-bed | 10 direct + admin | 15 direct + admin | ~$850K–$1.1M |

(Payroll estimates based on MA median wages for CNAs, RNs, program directors. Staffing is 60-70% of total operating cost.)

### C. Lease Cost Parameters

The model needs per-area commercial lease rates. Key variables:
- **$/sq ft/year** (NNN or gross lease)
- **Lease type** (triple net vs. full service — affects who pays taxes/insurance/maintenance)
- **Buildout/TI allowance** (tenant improvement budget for ADA compliance, medical-grade flooring, etc.)
- **Lease term** (typically 5-10 years for healthcare facilities)

### D. Revenue Parameters

- **Reimbursement rate:** $156/day (MassHealth ADH rate, fixed regardless of location)
- **Operating days:** ~250 days/year (Mon-Fri, minus holidays)
- **Census (occupancy):** the critical variable — modeled at 70%, 80%, 90%

| Metric | 30-bed facility | 60-bed facility |
|---|---|---|
| Max annual revenue | $1,170,000 | $2,340,000 |
| At 80% occupancy | $936,000 | $1,872,000 |

### E. Other Operating Costs

- **Insurance:** $15K–$30K/year (liability + property)
- **Utilities:** $12K–$24K/year
- **Food/supplies:** ~$8–$12/participant/day
- **Transportation:** (if provided) $50K–$100K/year
- **Licensing/compliance:** $5K–$10K/year
- **Admin/back-office:** 10-15% of revenue

---

## Real Estate Data Sources for Wave 2

### Tier 1: Automated / API-Driven (for all target areas)

**Zillow / Redfin research data (free)**
- Zillow Home Value Index at zip level — downloadable CSV from zillow.com/research/data
- Not commercial, but establishes a relative cost baseline across geographies
- Already planned in Wave 1; carries forward as the default cost layer

**RentCast API (free tier: 50 calls/month)**
- https://www.rentcast.io/api
- Covers 140M+ properties, residential + some commercial
- 50 free API calls is enough to spot-check the top 10–15 target zip codes
- Returns market averages and rent trends by zip

**Census Median Gross Rent — Table B25064 (free)**
- Already in the Wave 1 pipeline via Census API
- Proxy for relative area cost; not a commercial lease rate, but directionally useful

### Tier 2: Scraping Commercial Listings (for top 5-10 areas)

**LoopNet scraping**
- LoopNet (owned by CoStar) is the largest public commercial listing site
- Scrapable via tools like [Browse AI](https://www.browse.ai/t/extract-list-properties-loopnet) (free tier available), [Apify LoopNet scraper](https://apify.com/parseforge/loopnet-scraper), or custom Playwright scripts
- Can filter by property type (medical/office/retail), zip code, lease vs. sale, $/sq ft
- Gives actual asking lease rates for available spaces in target areas
- **Risk:** CoStar may block scrapers; data is asking price, not closed deals

**Crexi scraping**
- [Crexi](https://www.crexi.com) is a growing alternative to LoopNet
- [Apify Crexi scraper](https://apify.com/memo23/apify-crexi/api) — free tier: 100 results/run
- Includes NOI, cap rate, lease terms, tenant info
- Good for cross-referencing LoopNet data

**Approach:** For each of the top 5-10 opportunity zones from Wave 1, scrape LoopNet + Crexi for commercial spaces that meet our size requirements (2,500–5,000 sq ft, medical/office zoning). Extract asking lease rates to feed into the financial model.

### Tier 3: Premium Data (if the client wants precision)

**CompStak Exchange (free for CRE professionals)**
- https://compstak.com/exchange
- Crowdsourced actual lease comps (closed deals, not asking prices)
- Free if you contribute comps in return (give-to-get model)
- Requires being a CRE professional — Dioun may qualify or could partner with a broker

**CompStak API (enterprise, custom pricing)**
- https://compstak.com/data-api
- 60K+ monthly comps, granular lease-level data (starting rent, concessions, term)
- Likely $$$, but gives the most accurate lease rate data available

**CoStar (enterprise, ~$1,000+/month)**
- Gold standard for commercial RE data
- Only worth it if Dioun plans to do this analysis repeatedly across multiple markets

**Crexi Intelligence (paid)**
- 153M+ property records, 46M+ verified comps
- Exportable sales and lease comps
- Pricing not public; likely enterprise-tier

---

## What the Tool Builds in Wave 2

### 1. Site Feasibility Calculator

For each opportunity area, an interactive panel that lets a user adjust:
- Facility size (30 / 45 / 60 beds — slider)
- Care mix (% basic vs. complex — affects staffing ratio)
- Target occupancy (70% / 80% / 90%)
- Lease rate (auto-populated from data, user-adjustable override)

And outputs:
- Required square footage
- Estimated annual lease cost
- Required staffing headcount + payroll estimate
- Total annual operating cost
- Annual revenue at target occupancy
- **Net margin and breakeven occupancy**

### 2. Opportunity Comparison Table

Side-by-side view of the top 5-10 areas with:
- 65+ population density (from Wave 1)
- Nearest competitor distance (from Wave 1)
- Demographic fit score (from Wave 1)
- Avg commercial lease rate ($/sq ft/yr)
- Estimated annual lease cost for a 30-bed and 60-bed facility
- Breakeven occupancy %
- Projected annual margin at 80% occupancy
- **Overall opportunity score** (weighted composite)

### 3. Available Spaces Map Layer

On the Wave 1 map, overlay actual commercial listings from LoopNet/Crexi:
- Pin = available commercial space
- Tooltip: address, sq ft, asking lease rate, property type
- Filtered to medical/office spaces in the right size range
- Clicking a pin runs it through the feasibility calculator

### 4. Scenario Modeler

A simple what-if tool:
- "What if we leased 4,000 sq ft at $18/sq ft NNN in Brockton?"
- Plug in actual numbers from a specific listing
- Get back a projected P&L with staffing, overhead, revenue at various occupancy levels
- Exportable as a one-page summary (PDF or print-friendly HTML)

---

## Data Pipeline for Wave 2

```
Wave 1 gap analysis results (top opportunity zones)
        │
        ├──► Zillow ZHVI + Census rent data (automated, all zones)
        ├──► RentCast API (automated, top 15 zips)
        ├──► LoopNet scrape (semi-automated, top 10 zones, filtered by size/type)
        ├──► Crexi scrape (semi-automated, cross-reference)
        │
        ▼
Lease rate dataset per zone ($/sq ft/yr, available listings)
        │
        ├──► MA regulatory parameters (50 sq ft/person, staffing ratios)
        ├──► MA wage data (BLS median wages for CNA, RN, admin)
        ├──► Fixed revenue rate ($156/day)
        │
        ▼
Financial model per zone
        │
        ▼
Interactive dashboard: calculator + comparison table + map overlay
```

---

## Open Questions for Wave 2

- [ ] Does Dioun have a target facility size (30 or 60 beds) or should the tool model both?
- [ ] Is $156/day the only reimbursement rate, or are there private-pay or tiered rates?
- [ ] Does Dioun already have a commercial RE broker relationship (for CompStak Exchange access)?
- [ ] What's the expected care mix (basic vs. complex) — this significantly affects staffing cost?
- [ ] Does Dioun provide transportation to participants? (Major cost variable)
- [ ] Is there a target ROI or margin threshold that would qualify/disqualify a location?
- [ ] Buildout budget — does Dioun expect turnkey medical space or are they willing to do TI on general office/retail?

---

## Cost for Wave 2 Data

| Source | Cost | Coverage |
|---|---|---|
| Zillow ZHVI | Free | All zips, residential proxy |
| Census median rent | Free | All tracts |
| RentCast API | Free (50 calls/mo) | Top 15 zips |
| LoopNet scraping | Free (Browse AI free tier) or ~$50/mo (Apify) | Top 10 zones |
| Crexi scraping | Free (Apify free tier, 100 results/run) | Cross-reference |
| BLS wage data | Free | MA state-level |
| CompStak Exchange | Free (if CRE professional) | Actual lease comps |
| **Total** | **$0–$50/mo** | |

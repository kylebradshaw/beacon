# Beacon

Market opportunity analysis tool for Dioun Health — identifies underserved areas for adult daycare facility placement in Massachusetts.

## Auth gate

The dashboard is protected by a daily-rotating code derived from a shared `AUTH_SEED`. Codes rotate at midnight Eastern Time.

### Getting today's code

```bash
pnpm access-code            # prints today's code
pnpm access-code --copy     # copies to clipboard (macOS)
pnpm access-code --date 2026-04-15  # preview a future date's code
```

Share the code with stakeholders via any secure channel (email, text, Signal). The code expires at midnight ET.

### Rotating AUTH_SEED

If the seed is compromised or at a project phase boundary:

1. Generate a new seed: `openssl rand -hex 32`
2. Update `.env` locally (for `pnpm access-code`)
3. Update Azure SWA Configuration:
   ```bash
   az staticwebapp appsettings set \
     --name beacon-swa \
     --resource-group beacon-rg \
     --setting-names "AUTH_SEED=<new-seed>"
   ```
4. Redeploy: `git tag v<next> && git push origin v<next>`

All previously issued codes and tokens become invalid immediately.

## Deployment

Beacon is hosted on Azure Static Web Apps at `https://beacon.sdir.cc`.

### Fresh setup (one-time)

1. `az login` — authenticate to the correct Azure subscription
2. Run `./scripts/deploy/provision-azure.sh` — creates the SWA resource, sets `AUTH_SEED`, and prints the default hostname
3. Add a CNAME record in Namecheap for `sdir.cc`:
   - **Type:** CNAME
   - **Host:** beacon
   - **Value:** `<random>.azurestaticapps.net` (shown by the provisioning script)
4. Re-run `./scripts/deploy/provision-azure.sh` to attach the custom domain and provision TLS
5. Add `AZURE_STATIC_WEB_APPS_API_TOKEN` as a GitHub Actions secret (get it from Azure Portal → SWA resource → Manage deployment token)
6. Approve the Azure-to-GitHub OAuth connection if prompted in browser

### Deploying

Deploys are triggered by git tags only — ordinary pushes to master do not deploy.

```bash
git tag v0.1.0
git push origin v0.1.0
```

Manual deploys are also available via `workflow_dispatch` in the GitHub Actions UI.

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

2026.05.02 manually downloaded some .csv files and put in the data folder for TN related feature for monday demo

## CLAUDE

`docker sandbox run claude .`

`chmod +x once.sh`

`./ralph/once.sh "./plans/admin-analytics-plan.md ./prd/admin-analytics-prd.md"`

### LOCAL AFK

`./ralph/afk.sh "./plans/beacon-mvp.md ./prd/beacon-mvp.md" 20`

### GH ISSUES AFK

`./ralph/afk.sh 20`

## RESOURCES

- <https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities> — DPH facility list (manual download)
# Beacon-Legacy

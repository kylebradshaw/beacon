# Plan: Illinois at MA parity, Tennessee switched off

> Requested 2026-11-09. Goal: Illinois carries the same data set as Massachusetts (tier `full`), and Tennessee is turned off by a config switch that can turn it back on without re-ingesting. Builds on `src/app/beacon.config.ts`, added on branch `worktree-ethnicity-toggle` for the ethnicity toggle.

## Execution status (2026-11-09)

Phases 1 to 5 are done on branch `worktree-ethnicity-toggle`. Phase 0 was skipped because Phase 5 took IL straight to `full`. The decisions used the recommendations above: scrape IDoA, capacity blank with a warning, $125.92 per day (6 hours plus 2 rides), 1:7 staffing, and TN files kept in the bundle.

- Illinois is `full`: 46 IDoA sites, 116 NPI records (99 after dedupe), 496 CMS home health agencies, 603 geriatric physicians and 3,265 tracts. `il-data-quality.json` carries 2 warnings: 1 site did not geocode and no site has capacity.
- Tennessee is off: `states.disabled` is `['tn']`, the manifest shows `hasArtifacts: false`, `tracts.pmtiles` holds IL, MA and OH only (8,053 tracts), and a browser run made no `tn-*` request.
- The legend no longer calls capacity trustworthy for a `full` state whose list has no capacity (`dataQualityExplanation` in `src/app/map/data-quality.helpers.ts`).
- Tests: 506 Angular, 222 script and 28 API tests pass, and all three typechecks pass.

NPI cross-check (same ZIP or same normalized name):

- 64 of 99 NPI adult day records match no IDoA site. NPI covers many providers outside the Community Care Program list.
- 13 of 46 IDoA sites have no NPI record.
- No source has an adult day record in the Springfield area (ZIP 627xx). The Sangamon gap is not specific to IDoA.

Open items:

- "Active Day of Moline, 4011 Avenue of the Cities Suite 102" did not geocode. The Census geocoder probably fails on the suite number. Strip suite text before geocoding, or add the coordinates to `data/geocode-cache.json`.
- Re-enabling TN is covered by unit tests (`loadedStateKeys` with an empty list) but was not run end to end.
- The feasibility calculator does not exist yet, so the IL constants have no UI consumer. `resolveStateConstants('il')` returns the curated values without the defaults warning.
- Capacity needs the FOIA request to IDoA, which has not been filed.
- The e2e selectors in `e2e/toolbar-regressions.spec.ts` for the Age, Language and Radius selects fail on `main` too, because the Mode select now comes first.

## Where things stand

- Illinois is registered but has no data. `scripts/state-registry.ts:123-127` and its mirror in `src/app/state-registry.ts` list IL as `npiOnly` with `hasArtifacts: false`, and `data/state-rollout-priority.json:78-84` has it `queued`.
- MA is the only `full` state. `src/assets/data/ma-data-quality.json` shows `dph` 154, `npi` 334 and `cms-home-health` 266. OH and TN are `npi-only` (TN has `npi` 92 and `cms-home-health` 121).
- No state's licensure list was scraped. MA uses an Excel file downloaded from mass.gov and saved to `data/dph-facilities.xlsx` (`download` adapter). OH and TN use only the federal NPI Registry API and the national CMS home health file (`npiOnly` adapter). The `scrape` adapter (`scripts/facility-fetcher-adapter.ts:136-165`) is a stub that returns "not implemented".
- The tier rule lives in `scripts/data-quality.ts:59-76`. A `download`, `scrape` or `manual` adapter is `full` only when both the `dph` (state licensure) and `npi` sources succeed. CMS home health never gates the tier.
- Federal sources already cover IL. Census ACS and TIGER fetch by FIPS (`17`), and NPI and CMS home health filter by `npiState`. `data/cms-geographic-variation-state-county.csv` has 103 IL county rows, so homecare utilization estimates work unchanged.
- Four code paths assume MA:
  - `scripts/ingest.ts:143` reads the DPH Excel only when `entry.key === 'ma'`.
  - `scripts/ingest.ts:206-228` fails loudly on a missing source only for MA. Any other state quietly drops to NPI-only.
  - `src/app/map/facility-detail.ts:23,28` hardcode `, MA` in Google search and map links.
  - `STATE_CONSTANTS` in `scripts/state-constants.ts:44` and `src/app/state-constants.ts:44` only has `ma`. Every other state gets MA values plus a warning.
- Today the only on/off switch is `hasArtifacts`, set in both registries (`DEPLOYMENT.md`, "REMOVE STATE ON MAP"). Four places ignore it:
  - `active-state-detector.service.ts:53` loops `ALL_STATE_KEYS`.
  - `search-jump.service.ts:14,43` loops `ALL_STATE_KEYS` and `ALL_ANCHORS`.
  - `scripts/build-tiles.ts:63` picks every state with a tract file on disk.
  - `scripts/build-manifest.ts:104,135` copies the raw flag.
- Size is not a new risk. IL has 3,265 tracts in the 2020 vintage, against MA at 1,620 and OH at 3,168, and OH already ships.

## Can the IL provider list be scraped?

Yes, with limits. Probed on 2026-11-09 with about 12 requests: 3 county searches and 5 provider detail pages.

- The site is the Illinois Department on Aging (IDoA) Provider Profile Search, `https://webapps.illinois.gov/AGE/ProviderProfileSearch`. It is a server-rendered ASP.NET MVC app. It has no login, no captcha and no anti-forgery token. `robots.txt` returns 404, so the site states no crawl rules. No terms of use were found.
- Search step: POST the full "Advanced Search" form to `/AGE/ProviderProfileSearch/Search/FacilitySearchResults` with `SelectedService.Id=2` (Adult Day Service) and `SelectedCounty.CountyTypeId` set to a county id from 1 to 102 (for example DuPage 22, Lake 49, Sangamon 84, Cook 16). A POST with only those two fields returns HTTP 500. The whole form, with its default values, returns 200.
- The results list providers by name. Each name links to `/AGE/ProviderProfileSearch/Search/ProviderDetails?ChainId=<n>`. DuPage returned 14 adult day rows and Lake returned 9.
- Detail step: a GET on that link returns a "Provider Locations" block with site name, street, city, ZIP, phone and fax. That is enough to geocode. Example: ChainId 186, ESSE Adult Day Care Center, 515 S Wheaton Ave, Wheaton, IL 60187.
- Capacity is not on the site. None of the 5 sampled providers had completed the "Provider Profile survey". The page does not show what that survey contains.
- The results are providers that serve a county, not centers located in it. "Universal Industries", "CAPITAL CARE LLC" and "PATEL BRIJESHKUMAR" appear in both DuPage and Lake. Collect unique `ChainId` values across all counties, then take each location from its detail page.
- The same provider can appear twice, once in title case and once in capitals (for example "Universal Industries, Inc." as ChainId 495 and "UNIVERSAL INDUSTRIES INC" as 492). The one capitals record sampled (RIVERWALK ADULT DAY SERVICES, ChainId 411) had no site information. Skip records with no location, and dedupe the rest on normalized name plus address.
- Sangamon County (Springfield) returned no adult day providers. Either none is certified there, or the listing has gaps. Check this against the NPI results before trusting county coverage.
- The block is labelled "Provider Locations", so a provider may list more than one site. The sampled pages each had one. The parser must handle several.
- Expected load for a full pull: 102 county searches plus one detail page per unique provider. That is roughly 200 to 300 requests, or about 10 minutes with a 2-second delay.

## Architectural decisions

- **One config file.** `src/app/beacon.config.ts` gets a `states.disabled` list that defaults to `['tn']`. The file stays free of Angular imports, so the Angular app, the ingest scripts (relative import from `scripts/`) and the e2e specs all read the same object.
- **One predicate.** A state is live when `hasArtifacts && !disabled`. Write this as a pure function, `loadedStateKeys(registry, disabled)`, in both registry mirrors. `LOADED_STATE_KEYS` comes from it, and so do the tile and manifest defaults. Tests call the function directly, so nothing needs module mocking.
- **Disabled means "behaves like a state with no artifacts".** TN stays detectable and searchable like the 47 other unloaded states, but nothing loads, tiles or advertises its data. That avoids a third state category.
- **Keep TN artifacts in the repo.** Turning TN back on means removing it from `states.disabled` and rebuilding the manifest and tiles. No re-ingest is needed.
- **IL facilities come through the existing `manual` adapter, fed by a separate scraper script.** A new `scripts/il-idoa-scraper.ts` pulls the IDoA search and writes `data/manual-licensure/il.csv`. Ingest then reads that file through the `manual` adapter (`scripts/facility-fetcher-adapter.ts:92`). Keep the scraper out of ingest. The weekly cron would otherwise send about 300 requests to a state site every run, and a change to the site's HTML would break ingest instead of a single script. A committed CSV can also be reviewed in a diff. Building the real `scrape` adapter can wait until a second state needs scraping.
- **Income brackets stay national.** `INCOME_OPTIONS` (`src/app/filters/filter.types.ts:71-77`) already applies to every state. `MA_MEDIAN_INCOME` at `:69` is unused. Per-state brackets are a separate ticket.

## Decisions needed

These change the IL numbers, so settle them before Phases 3 and 4.

1. **Where the IL facility list comes from.** IDoA publishes certified adult day service providers only through its search form, with no export, CSV or API. Scraping it works (see "Can the IL provider list be scraped?").
   - Option A: scrape it with `scripts/il-idoa-scraper.ts` and save the result as `il.csv`.
   - Option B: file a FOIA request with IDoA for the certified provider list with capacity.
   - Recommendation: do Option A now, and file Option B in parallel for capacity and as a check on coverage. Ask the client whether they are comfortable scraping a state site. No terms or `robots.txt` forbid it, but it is their name on the work.
2. **Capacity.** The MA list includes licensed capacity. The IDoA search does not: none of the 5 sampled providers had completed the profile survey. Without capacity, the feasibility calculator shows 0. This is the same failure the MA guard in `ingest.ts:206-228` stops.
   - Option A: ship with capacity blank and add a data-quality warning.
   - Option B: wait for the FOIA response.
   - Recommendation: Option A, with the warning. Add capacity when the FOIA response arrives.
3. **Daily rate.** Illinois pays by the hour, not by the day. The Community Care Program rate is $16.84 per hour for adult day service (S5100) and $12.44 per one-way ride (T2003), effective 2026-01-01 (`https://ilaging.illinois.gov/programs/ccp/current-rates.html`). `medicaidDailyRate` needs an assumed day length:

   | Assumed day | Service only | With 2 rides |
   | --- | --- | --- |
   | 6 hours | $101.04 | $125.92 |
   | 8 hours | $134.72 | $159.60 |

   Bills SB1845 and HB4916 would raise the rates to $17.84 and $13.44. Recommendation: 6 hours plus 2 rides ($125.92), with the assumption written into the `source` string.
4. **Staffing ratio.** 89 Ill. Adm. Code 240.1555(c) uses a sliding table: 2 staff for 1 to 12 participants, up to 6 staff for 36 to 45, then 1 more per 7 extra participants. It has no basic and complex tiers. The feasibility model takes a single 1:N ratio.
   - Recommendation: set both ratios to 1:7, the table's marginal rate, and note it in `source`.
   - A real staffing table would need a change to `StateConstants`. Defer that.
5. **TN files in the shipped bundle.** Angular copies `src/assets` as it is, so `tn-*.geojson` stays publicly fetchable even though the app never requests it.
   - Option A: accept it.
   - Option B: add an `ignore` glob for `data/tn-*` in `angular.json`. That is a second, manual edit whenever the switch flips.
   - Recommendation: Option A, unless TN data must not be reachable at all.

---

## Phase 0 (optional): Illinois at OH and TN level now

### Phase 0: what to build

- IL is already registered with the `npiOnly` adapter, the same as OH and TN. Set `hasArtifacts: true` for IL in both registries, run `pnpm ingest --states il`, then `pnpm build:tiles` and `pnpm build:manifest`.
- This puts IL on the map at tier `npi-only` with tracts, NPI facilities, CMS home health, physicians and homecare estimates, while Phases 1 to 5 bring it to `full`.
- Skip this phase if a partial IL in front of the client would cause confusion.

### Phase 0: acceptance criteria

- [ ] `il-data-quality.json` shows tier `npi-only`, and the legend shows the matching badge.
- [ ] `pnpm test:all` passes after updating the loaded-set assertions in `scripts/__tests__/state-registry.spec.ts:21-27`.

---

## Phase 1: State switch in `beacon.config.ts`, TN off

### Phase 1: what to build

- Add `states: { disabled: readonly string[] }` to `BeaconConfig`, defaulting to `['tn']`. Add a spec that pins the default and checks that every listed key exists in `STATE_REGISTRY`.
- Add a pure `loadedStateKeys(registry, disabled)` to `scripts/state-registry.ts` and `src/app/state-registry.ts`. Derive `LOADED_STATE_KEYS` from it with `BEACON_CONFIG.states.disabled`.
- `scripts/build-tiles.ts:57-65`: by default, use `LOADED_STATE_KEYS` instead of "every state with a tract file on disk". An explicit `--states` flag still wins.
- `scripts/build-manifest.ts:70-89`: write `hasArtifacts` as the loaded predicate, so `manifest.service.ts` sees TN as unloaded.
- `scripts/ingest.ts:80`: the default set already uses `LOADED_STATE_KEYS`. When `--states` names a disabled state, still ingest it, so hidden artifacts can be refreshed, but log a warning.
- `src/app/map/methodology-panel.html:55`: show the Tennessee bullet only while TN is loaded.
- `data/state-rollout-priority.json`: set TN's status from `live` to `paused`. First check whether anything validates the status values.
- `.claude/plan/phase-7-cron-runbook.md`: the planned smoke job hardcodes MA plus TN. Change it to MA.
- `DEPLOYMENT.md`, "REMOVE STATE ON MAP": point option 1 at `states.disabled` instead of editing two registries.
- Tests that assume TN is loaded:
  - `scripts/__tests__/state-registry.spec.ts:14,21-27,48-51`
  - `scripts/__tests__/build-manifest.spec.ts:17-20,30-34`
  - `src/app/map/map.spec.ts:252-255`
  - `src/app/map/population-layer.service.spec.ts:90`
  - `src/app/map/physician-layer.service.spec.ts:69,203`
  - `src/app/map/load-state.vitest.ts:149-263`
  - `src/app/map/data-quality.service.vitest.ts`
  - `src/app/map/legend.spec.ts:185`
  - `src/app/map/manifest.service.vitest.ts:40-42,117`
  - `src/app/toolbar/state-picker.vitest.ts:42-46`
  - `src/app/map/default-view.vitest.ts:22`
  - `src/app/map/methodology-panel.spec.ts:75`

  Where a test only needs a second loaded state, switch it to OH. Where it tests TN itself, call `loadedStateKeys` with an empty disabled list.

### Phase 1: acceptance criteria

- [x] `BEACON_CONFIG.states.disabled` is `['tn']`, and a test pins it.
- [x] TN is missing from the state picker, the default fit bounds and every layer load. No request goes out for `tn-*` files.
- [x] After `pnpm build:manifest`, TN shows `hasArtifacts: false`. After `pnpm build:tiles`, `tracts.pmtiles` has no TN tracts.
- [ ] Clearing the list and rebuilding the manifest and tiles brings TN back with no other edits.
- [x] `pnpm test:all`, `pnpm typecheck` and `pnpm typecheck:scripts` pass.

---

## Phase 2: Remove the MA-only assumptions IL would hit

### Phase 2: what to build

- `scripts/ingest.ts:206-228`: apply the missing-source guard to any `manual` or `download` state, not only MA. An IL ingest without `il.csv` must fail with an actionable message, not ship as NPI-only. Keep `BEACON_ALLOW_NPI_ONLY=1` as the override.
- `src/app/map/facility-detail.ts:23,28`: build the search and map queries from the facility's own `state` field (`scripts/types.ts:101`). First confirm the frontend facility type carries it.
- `parseManualLicensureCsv` (`scripts/facility-fetcher-adapter.ts:272`) splits on bare commas. A provider name such as "Smith, Inc." breaks the row. Add quoted-field handling, with tests.
- Leave `scripts/facility-fetcher.ts:87` (`state: 'MA'`) as it is. It belongs to the MA DPH Excel parser, which IL does not use.

### Phase 2: acceptance criteria

- [x] An ingest of any `manual` state without its CSV exits non-zero and prints the expected path.
- [x] Facility search and map links use the facility's state. A test covers an IL facility.
- [x] The manual CSV parser handles quoted fields with commas. Tests cover it.

---

## Phase 3: Illinois facility list (IDoA scraper)

### Phase 3: what to build

- Add `scripts/il-idoa-scraper.ts` and a `pnpm scrape:il` script entry:
  - Load the Advanced Search page once and keep its cookies and default form values.
  - For each county id from 1 to 102, POST the full form with `SelectedService.Id=2`. Collect every `ChainId` from the results.
  - GET each unique `ProviderDetails?ChainId=<n>` and parse every location in the "Provider Locations" block.
  - Drop records with no location. Dedupe on normalized name plus street address.
  - Write `data/manual-licensure/il.csv` with the columns `name,address,city,state,zip,capacity`, leaving `capacity` blank. Quote fields that contain commas, which needs Phase 2's parser fix.
  - Wait 2 seconds between requests, send a generic user agent, and stop on repeated HTTP errors instead of retrying hard.
  - Print a summary: counties searched, unique providers, providers with no location, and rows written.
- Pull the parsing into pure functions (`parseSearchResults(html)`, `parseProviderDetails(html)`). Test them against saved HTML fixtures in `scripts/__tests__/fixtures/idoa/`: one search page, one detail page with a location, one without, and one with several locations if such a page turns up. Tests never touch the network.
- Check Cook County separately. The simple map search splits Cook by Chicago ZIP and suburban township. Confirm that the advanced search with county id 16 returns the whole county. If it does not, loop over the ZIP and township ids too.
- Record where the data came from: source URL, pull date, method, and that capacity is blank. Put this in `docs/DATA.md`, and add the pull date to the CSV header comment or file name for the staleness check.
- If capacity is blank, have the manual adapter add a data-quality warning, so the legend's warning count shows it.
- Geocoding goes through `geocodeManualRecords`, and results land in `data/geocode-cache.json`.
- Cross-check against NPI: list the IL NPI adult day records that match no scraped site, and the reverse. Sangamon County is the first case to explain.

### Phase 3: acceptance criteria

- [x] `pnpm scrape:il` finishes and prints its summary. The parser tests pass without network access.
- [ ] `il.csv` parses with no skipped rows. Every row geocodes inside the IL bounds in the registry.
- [x] The NPI cross-check is written up, including the Sangamon result.
- [x] `docs/DATA.md` records the provenance.

---

## Phase 4: Illinois constants

### Phase 4: what to build

- Add `STATE_CONSTANTS.il` to both mirrors:
  - `medicaidDailyRate` from Decision 3.
  - `spaceSqftPerParticipant: 40`, from 89 Ill. Adm. Code 240.1550(b)(2).
  - Both staffing ratios from Decision 4.
  - A `source` string that states the hourly-to-daily assumption and the ratio approximation.
- Add `ensureShape('il')` to `src/app/state-constants.vitest.ts` next to the existing `ensureShape('tn')`, plus a test that `resolveStateConstants('il').usingDefaults` is `false`.

### Phase 4: acceptance criteria

- [ ] The feasibility calculator shows IL values with no "using MA defaults" warning.
- [x] Both mirrors match, and the mirror test passes.

---

## Phase 5: Ingest and publish Illinois

### Phase 5: what to build

- In both registries, set IL to `adapter: 'manual'` and `hasArtifacts: true`.
- Run `pnpm ingest --states il`, then `pnpm build:tiles` and `pnpm build:manifest`. Check the result with `scripts/validate-manifest.ts`.
- Add an Illinois bullet to `methodology-panel.html`, with the same federal sources as MA plus the IDoA list.
- Set IL in `data/state-rollout-priority.json` to `live`, adapter `manual`.
- Update `scripts/__tests__/state-registry.spec.ts` so the loaded set is MA, OH and IL. TN is disabled.

### Phase 5: acceptance criteria

- [x] `il-data-quality.json` shows tier `full`, with `dph` and `npi` both ok.
- [x] Choosing Illinois in the state picker shows facility pins, the 65+ choropleth, language and income filters, homecare modes, physicians, and a "Full" data-quality badge.
- [x] Parity check against MA:

  | Data point | MA | IL target |
  | --- | --- | --- |
  | Tract demographics (age, language, income) | Census ACS | Census ACS |
  | Licensed adult day facilities | DPH Excel download (154) | IDoA search, scraped to `il.csv` |
  | Facility capacity | DPH | Not on the IDoA site; FOIA (Decision 2) |
  | NPI facilities | 334 | NPI by `IL` |
  | CMS home health | 266 | CMS by `IL` |
  | Physicians | CMS | CMS |
  | Homecare utilization | CMS Geographic Variation | Same, 103 counties |
  | Curated constants | MassHealth, 105 CMR 158 | CCP rate, 89 Ill. Adm. Code 240 |
  | Tier | `full` | `full` |

- [x] `pnpm test:all` and both typechecks pass.

---

## Risks and open items

- IL facility data will go stale. The weekly cron does not run the scraper, so someone has to rerun `pnpm scrape:il` (quarterly is a reasonable start). A staleness warning keyed to the pull date would help.
- The scraper depends on the IDoA page layout. A redesign breaks it. The fixture tests catch parser changes but not site changes, so the summary output has to be read on every run.
- IL may undercount private centers. IDoA certifies providers for the Community Care Program, and private-pay centers may not appear. The Sangamon result points the same way. This is not verified.
- The rate may change. The pending bills raise the hourly rate by $1.00 and each ride by $1.00.
- The IL median household income of $83,390 (ACS 2020 to 2024) comes from a search snippet and is not verified. This plan does not use it. If it is ever used, check it with the Census API (`B19013_001E`, `for=state:17`).
- The regulation citations come from the Cornell LII copy, amended 2024-07-16. Confirm them against the official JCAR copy before a client pitch.

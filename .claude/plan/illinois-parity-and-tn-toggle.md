# Plan: Illinois at MA parity, Tennessee switched off

> Requested 2026-11-09. Goal: Illinois carries the same data set as Massachusetts (tier `full`), and Tennessee is turned off by a config switch that can turn it back on without re-ingesting. Builds on `src/app/beacon.config.ts`, added on branch `worktree-ethnicity-toggle` for the ethnicity toggle.

## Where things stand

- Illinois is registered but has no data. `scripts/state-registry.ts:123-127` and its mirror in `src/app/state-registry.ts` list IL as `npiOnly` with `hasArtifacts: false`, and `data/state-rollout-priority.json:78-84` has it `queued`.
- MA is the only `full` state. `src/assets/data/ma-data-quality.json` shows `dph` 154, `npi` 334 and `cms-home-health` 266. OH and TN are `npi-only` (TN has `npi` 92 and `cms-home-health` 121).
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

## Architectural decisions

- **One config file.** `src/app/beacon.config.ts` gets a `states.disabled` list that defaults to `['tn']`. The file stays free of Angular imports, so the Angular app, the ingest scripts (relative import from `scripts/`) and the e2e specs all read the same object.
- **One predicate.** A state is live when `hasArtifacts && !disabled`. Write this as a pure function, `loadedStateKeys(registry, disabled)`, in both registry mirrors. `LOADED_STATE_KEYS` comes from it, and so do the tile and manifest defaults. Tests call the function directly, so nothing needs module mocking.
- **Disabled means "behaves like a state with no artifacts".** TN stays detectable and searchable like the 47 other unloaded states, but nothing loads, tiles or advertises its data. That avoids a third state category.
- **Keep TN artifacts in the repo.** Turning TN back on means removing it from `states.disabled` and rebuilding the manifest and tiles. No re-ingest is needed.
- **IL facilities come through the existing `manual` adapter.** The source is `data/manual-licensure/il.csv`, read by `scripts/facility-fetcher-adapter.ts:92`. Illinois has no bulk download (see Decision 1), so `download` cannot work, and the `scrape` adapter is a stub.
- **Income brackets stay national.** `INCOME_OPTIONS` (`src/app/filters/filter.types.ts:71-77`) already applies to every state. `MA_MEDIAN_INCOME` at `:69` is unused. Per-state brackets are a separate ticket.

## Decisions needed

These change the IL numbers, so settle them before Phases 3 and 4.

1. **Where the IL facility list comes from.** The Illinois Department on Aging publishes certified adult day service providers only through its search form (`https://webapps.illinois.gov/AGE/ProviderProfileSearch`), county by county, with Cook County split by ZIP code and township. It has no export, CSV or API.
   - Option A: extract the list by hand or with a one-off script and save it as `il.csv`.
   - Option B: file a FOIA request with IDoA for the certified provider list with capacity.
   - Recommendation: start Option B now, and use Option A to unblock work while you wait.
2. **Capacity.** The MA list includes licensed capacity. It is not confirmed that the IDoA search shows capacity. Without capacity, the feasibility calculator shows 0. This is the same failure the MA guard in `ingest.ts:206-228` stops.
   - Option A: ship with capacity blank and add a data-quality warning.
   - Option B: wait for the FOIA response.
   - Recommendation: Option A, with the warning.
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

- [ ] `BEACON_CONFIG.states.disabled` is `['tn']`, and a test pins it.
- [ ] TN is missing from the state picker, the default fit bounds and every layer load. No request goes out for `tn-*` files.
- [ ] After `pnpm build:manifest`, TN shows `hasArtifacts: false`. After `pnpm build:tiles`, `tracts.pmtiles` has no TN tracts.
- [ ] Clearing the list and rebuilding the manifest and tiles brings TN back with no other edits.
- [ ] `pnpm test:all`, `pnpm typecheck` and `pnpm typecheck:scripts` pass.

---

## Phase 2: Remove the MA-only assumptions IL would hit

### Phase 2: what to build

- `scripts/ingest.ts:206-228`: apply the missing-source guard to any `manual` or `download` state, not only MA. An IL ingest without `il.csv` must fail with an actionable message, not ship as NPI-only. Keep `BEACON_ALLOW_NPI_ONLY=1` as the override.
- `src/app/map/facility-detail.ts:23,28`: build the search and map queries from the facility's own `state` field (`scripts/types.ts:101`). First confirm the frontend facility type carries it.
- `parseManualLicensureCsv` (`scripts/facility-fetcher-adapter.ts:272`) splits on bare commas. A provider name such as "Smith, Inc." breaks the row. Add quoted-field handling, with tests.
- Leave `scripts/facility-fetcher.ts:87` (`state: 'MA'`) as it is. It belongs to the MA DPH Excel parser, which IL does not use.

### Phase 2: acceptance criteria

- [ ] An ingest of any `manual` state without its CSV exits non-zero and prints the expected path.
- [ ] Facility search and map links use the facility's state. A test covers an IL facility.
- [ ] The manual CSV parser handles quoted fields with commas. Tests cover it.

---

## Phase 3: Illinois facility list

### Phase 3: what to build

- Get the list as settled in Decisions 1 and 2. Save it as `data/manual-licensure/il.csv` with the columns `name,address,city,state,zip,capacity`.
- Record where it came from: source URL, pull date, method, and whether capacity is present. Put this in `docs/DATA.md`.
- If capacity is blank, have the manual adapter add a data-quality warning, so the legend's warning count shows it.
- Geocoding goes through `geocodeManualRecords`, and results land in `data/geocode-cache.json`.

### Phase 3: acceptance criteria

- [ ] `il.csv` parses with no skipped rows. The row count matches the source.
- [ ] Every row geocodes inside the IL bounds in the registry.
- [ ] `docs/DATA.md` records the provenance.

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
- [ ] Both mirrors match, and the mirror test passes.

---

## Phase 5: Ingest and publish Illinois

### Phase 5: what to build

- In both registries, set IL to `adapter: 'manual'` and `hasArtifacts: true`.
- Run `pnpm ingest --states il`, then `pnpm build:tiles` and `pnpm build:manifest`. Check the result with `scripts/validate-manifest.ts`.
- Add an Illinois bullet to `methodology-panel.html`, with the same federal sources as MA plus the IDoA list.
- Set IL in `data/state-rollout-priority.json` to `live`, adapter `manual`.
- Update `scripts/__tests__/state-registry.spec.ts` so the loaded set is MA, OH and IL. TN is disabled.

### Phase 5: acceptance criteria

- [ ] `il-data-quality.json` shows tier `full`, with `dph` and `npi` both ok.
- [ ] Choosing Illinois in the state picker shows facility pins, the 65+ choropleth, language and income filters, homecare modes, physicians, and a "Full" data-quality badge.
- [ ] Parity check against MA:

  | Data point | MA | IL target |
  | --- | --- | --- |
  | Tract demographics (age, language, income) | Census ACS | Census ACS |
  | Licensed adult day facilities | DPH Excel (154) | IDoA list via `il.csv` |
  | Facility capacity | DPH | Per Decision 2 |
  | NPI facilities | 334 | NPI by `IL` |
  | CMS home health | 266 | CMS by `IL` |
  | Physicians | CMS | CMS |
  | Homecare utilization | CMS Geographic Variation | Same, 103 counties |
  | Curated constants | MassHealth, 105 CMR 158 | CCP rate, 89 Ill. Adm. Code 240 |
  | Tier | `full` | `full` |

- [ ] `pnpm test:all` and both typechecks pass.

---

## Risks and open items

- IL facility data will go stale. With no bulk download, the weekly cron cannot refresh it, so someone has to remember the manual pull. A staleness warning keyed to the pull date in the CSV would help.
- IL may undercount private centers. IDoA may list only centers certified for the Community Care Program. This is not verified.
- The rate may change. The pending bills raise the hourly rate by $1.00 and each ride by $1.00.
- The IL median household income of $83,390 (ACS 2020 to 2024) comes from a search snippet and is not verified. This plan does not use it. If it is ever used, check it with the Census API (`B19013_001E`, `for=state:17`).
- The regulation citations come from the Cornell LII copy, amended 2024-07-16. Confirm them against the official JCAR copy before a client pitch.

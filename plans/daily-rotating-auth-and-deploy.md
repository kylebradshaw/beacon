# Plan: Daily-rotating auth gate + Azure SWA deploy to beacon.sdir.cc

> Source PRD: [kylebradshaw/beacon#3](https://github.com/kylebradshaw/beacon/issues/3) — "Deploy Beacon to beacon.sdir.cc with daily-rotating password gate"

## Architectural decisions

Durable decisions that apply across all phases:

- **Routes**
  - `/` — gated Angular dashboard (all client-side routes fall back to `index.html` via `staticwebapp.config.json`)
  - `POST /api/authenticate` — accepts `{password}`, returns `{token}` on success, `{error}` on failure
  - No other API endpoints in scope
- **Auth primitive**
  - Single shared secret `AUTH_SEED` (32 random bytes, hex-encoded)
  - Daily code: `HMAC-SHA256(AUTH_SEED, "day:" + YYYY-MM-DD)` truncated to 32 bits, formatted as `BEACON-XXXX-XXXX` uppercase hex
  - Session token: `HMAC-SHA256(AUTH_SEED, "token:" + iat + ":" + exp)` packaged with payload as a signed string
  - Disjoint input prefixes (`day:` vs `token:`) so one seed safely serves both roles
- **Day boundary**: `America/New_York` (via `Intl.DateTimeFormat` with explicit timezone, DST handled by ICU)
- **Session storage**: sessionStorage (tab-close lifetime), with a 24-hour `exp` backstop in the signed token — not pinned to midnight
- **Trust model**: UX-only gate — no authenticated data endpoints; static GeoJSON files remain publicly fetchable by URL, which is explicitly acceptable
- **Key modules**
  - `code-derivation` — pure, deterministic, no I/O, plain JS so the CJS Function can `require` it without a build step
  - `token` — pure sign/verify, constant-time compare, plain JS for the same reason
  - CLI script imports both via relative path
- **Hosting**: Azure Static Web Apps, new dedicated resource (not shared with `gas.sdir.cc`)
- **Custom domain**: `beacon.sdir.cc`, CNAME on Namecheap → `<random>.azurestaticapps.net`, TLS via SWA-managed cert
- **Deploy trigger**: git tags matching `v*` plus manual `workflow_dispatch`. No push-to-master deploys
- **Build output**: `dist/beacon/browser` (Angular 21 new builder convention)
- **Secret storage locations**: Azure SWA Configuration (runtime) + local gitignored `.env` (CLI + dev). Same value in both. Rotation is manual
- **Dev escape hatch**: `environment.bypassAuth` preserved for local development builds only
- **Explicitly out of scope**: rate limiting, per-user revocation, TOTP, HttpOnly cookies, automated delivery, smoke tests (deferred to a follow-up PRD after initial tire-kicking)

---

## Phase 1: Auth primitive works end-to-end locally

**User stories**: 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 30, 31, 32, 33, 34, 35

### What to build

A complete vertical slice of the new auth model running entirely on localhost. Two deep, pure modules (`code-derivation`, `token`) with unit tests land first and are then consumed by the rewritten Azure Function and the Angular frontend in the same phase — so there is no point at which tested code sits unused. The `pnpm access-code` CLI ships in this phase because it shares the same module and is how the developer will actually interact with the auth during local testing.

At the end of this phase the developer can: run `pnpm access-code` to see today's code, start the app locally, paste the code into the login screen, and land on the dashboard with a signed token in sessionStorage. The old `AUTH_PASSWORD` env var is fully removed. All unit tests pass. Nothing about hosting, DNS, or Azure has been touched yet.

### Acceptance criteria

- [ ] `code-derivation` module exists as plain JS with a function that takes a seed and a `Date` and returns a `BEACON-XXXX-XXXX` formatted string
- [ ] `token` module exists as plain JS with sign and verify functions, uses `crypto.timingSafeEqual`, and rejects expired/tampered/wrong-seed tokens without throwing
- [ ] Known-vector unit test for `code-derivation` passes with a fixed seed + fixed date
- [ ] ET day-boundary test for `code-derivation` passes: two timestamps straddling midnight ET produce different codes; two timestamps inside the same ET day produce the same code
- [ ] Format regex test for `code-derivation` passes
- [ ] Sign/verify round-trip test for `token` passes
- [ ] Tampered-signature, wrong-seed, expired, and malformed-token tests for `token` all return `{valid: false}` with appropriate reasons and no throws
- [ ] Azure Function at `/api/authenticate` is rewritten to derive today's expected code from `AUTH_SEED`, constant-time compare against the submitted password, and return a signed token on success
- [ ] `AUTH_PASSWORD` env var is removed from the Function and from any env documentation
- [ ] `AuthService.login()` parses `{token}` responses and stores the token string in sessionStorage
- [ ] `AuthService` on boot reads the token, parses its local `exp`, and sets `isAuthenticated` accordingly (no `true`/`false` string in sessionStorage anymore)
- [ ] Existing `auth.service.spec.ts` and `login.spec.ts` are updated to the new contract and pass
- [ ] `environment.bypassAuth` in local dev builds still short-circuits the gate
- [ ] `environment.production.ts` does not bypass
- [ ] `pnpm access-code` prints today's code derived from `AUTH_SEED` in `.env`
- [ ] `pnpm access-code --copy` additionally copies to clipboard on macOS
- [ ] `pnpm access-code --date YYYY-MM-DD` prints the code for the specified date
- [ ] `.env.example` exists at the repo root documenting `AUTH_SEED`
- [ ] `.env` is gitignored
- [ ] End-to-end local demo: with `AUTH_SEED` set locally, running the app plus local Azure Functions runtime, submitting the code from `pnpm access-code` returns 200 + token and the dashboard renders; submitting yesterday's code (or anything else) returns 401
- [ ] Full Vitest suite green

---

## Phase 2: Live deployment to beacon.sdir.cc

**User stories**: 1, 2, 3, 4, 5, 6, 8, 23, 24, 25, 26, 27, 28, 29, 36, 37

### What to build

Everything needed to take the working local app from Phase 1 and make it reachable at `https://beacon.sdir.cc` with the gate enforced and TLS working. All Azure work is scripted via `az` CLI in a committed provisioning script so the operation is reproducible and auditable. Only the steps that genuinely cannot be automated — the Namecheap CNAME and any unavoidable one-time interactive auth prompts — appear in a short manual checklist inside the README. The auto-generated SWA GitHub Actions workflow lands as an Azure-authored commit, gets edited (output path, tag-only trigger), and becomes the single authoritative deploy path. The first real deploy is cut via a `v0.1.0` tag.

At the end of this phase, a stakeholder with today's code can open `https://beacon.sdir.cc` from any browser, log in, and use the dashboard. The developer has a README runbook covering: how to run `pnpm access-code`, how to rotate `AUTH_SEED`, and the manual steps required for fresh Azure/DNS setup.

### Scripted vs manual boundary

**Scripted** (a provisioning script under `scripts/deploy/` runs these via `az` CLI):
- Static Web App resource creation with GitHub source binding
- Setting the `AUTH_SEED` application setting
- Attaching `beacon.sdir.cc` as a custom domain (this command also blocks on cert validation, so no portal click needed after DNS resolves)
- Showing the assigned `<random>.azurestaticapps.net` hostname so the developer can copy it into Namecheap

**Manual** (documented in a README checklist — these are the only non-scripted steps):
- One-time `az login` if the developer isn't already authenticated to the right subscription
- Adding the CNAME record in Namecheap (vendor is external to Azure — unavoidable)
- Approving the Azure-to-GitHub OAuth connection on first SWA creation (one-time browser prompt)

Editing the auto-generated workflow file is done by Claude/developer directly as part of this phase's code changes, not by a manual UI click.

### Acceptance criteria

- [ ] `scripts/deploy/provision-azure.sh` exists and contains every `az` command needed to create a fresh Beacon SWA resource from zero, including resource group handling, SWA creation, app setting for `AUTH_SEED`, and custom hostname attachment
- [ ] The provisioning script is idempotent enough that re-running it on an existing resource is safe (or fails loudly with a clear reason, not silently)
- [ ] `staticwebapp.config.json` exists at the repo root with a navigation fallback to `/index.html` excluding `/assets/*`, `/api/*`, and common static file extensions
- [ ] The GitHub Actions workflow generated by Azure on SWA creation has been edited so that `output_location` is `dist/beacon/browser`
- [ ] The same workflow has been edited so that it triggers only on tags matching `v*` and on `workflow_dispatch` — the default push-to-master trigger is removed
- [ ] `AUTH_SEED` is set in Azure SWA Configuration and matches the value in the developer's local `.env`
- [ ] `beacon.sdir.cc` is attached as a custom domain on the SWA resource
- [ ] A CNAME record for `beacon` pointing to the `<random>.azurestaticapps.net` target exists in Namecheap DNS for `sdir.cc`
- [ ] `https://beacon.sdir.cc` resolves, serves the Angular app, and presents a valid SWA-managed TLS certificate
- [ ] Tagging a commit `v0.1.0` and pushing the tag triggers a deploy via the GitHub Actions workflow
- [ ] An ordinary `git push` to master does not trigger a deploy
- [ ] `workflow_dispatch` (manual run from the GitHub Actions UI) triggers a deploy
- [ ] Live login works: submitting the code from `pnpm access-code` on the live URL returns 200 + token and lands on the dashboard
- [ ] Live login rejects an incorrect password with a clear error message in the UI
- [ ] Direct-hit deep links (e.g. `/some/angular/route`) served from the live URL return the SPA shell, not 404
- [ ] README contains a section on: (a) how to run `pnpm access-code` and share the result, (b) how to rotate `AUTH_SEED` (update Azure Configuration + local `.env`, redeploy), (c) the fresh-setup manual checklist (Azure OAuth consent, Namecheap CNAME)
- [ ] `AUTH_PASSWORD` does not appear anywhere in Azure SWA Configuration

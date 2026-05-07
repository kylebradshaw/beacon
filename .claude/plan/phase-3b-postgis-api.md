# Phase 3b: PostGIS + REST API (deferred build, decided shape)

> Phase 9 of `scaling-to-50-states-implementation.md`. Documentation only — no code in this phase.

This document captures the architectural decisions for Phase 3b in enough detail that, when the trigger fires, implementation begins without re-debating shape.

## When to start

Trigger condition — **a documented query pattern that flat files cannot serve well**. Examples:

- Arbitrary bbox queries across all 50 states (the frontend wants to fetch facilities inside an arbitrary rectangle without round-tripping a per-state JSON)
- Server-side scoring (analyst tweaks a weight in the UI; the API recomputes top-N opportunities on the fly)
- Per-user filters, saved searches, or any state that doesn't fit a static asset
- Multi-tenant data partitioning (different M&A teams, different deal-pipelines)

If none of these have a real, written user story behind them, **do not build 3b**. The static-artifact path (3a) is not a temporary hack — for a read-only, low-write-frequency dataset of this size, it may be the right long-term shape. Defer until a query pattern demands the upgrade.

## Architectural shape

**Docker is the unit of deployment.** A single `docker-compose.yml` at the repo root defines the full stack. The same compose file runs locally, in CI, and (with environment overlays) in cloud. The same `api` image is pushed to a registry and deployed to the cloud host. Local-cloud parity is non-negotiable: env-var-injected config only, no environment-baked images.

### `docker-compose.yml` layout

```yaml
services:
  postgis:
    image: postgis/postgis:16-3.4
    environment:
      POSTGRES_USER: beacon
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?required}
      POSTGRES_DB: beacon
    volumes:
      - postgis-data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  api:
    build: ./api
    image: beacon/api:latest
    environment:
      DATABASE_URL: postgres://beacon:${POSTGRES_PASSWORD}@postgis:5432/beacon
      LOG_LEVEL: ${LOG_LEVEL:-info}
      AUTH_TOKEN: ${BEACON_AUTH_TOKEN:?required}
    depends_on:
      - postgis
    ports:
      - "8080:8080"

volumes:
  postgis-data:
```

A separate `docker-compose.test.yml` (or a profile) brings up an isolated DB with seeded fixtures so tests don't collide with local dev data.

### Migrations

Schema-managed migrations are required from day one. Pick one:

- `node-pg-migrate` — minimal, works in Node, plays well with TypeScript.
- `sqitch` — language-agnostic, works well if the API ends up Python.
- Equivalent (`graphile-migrate`, `migra`, etc.) — fine if the team has prior preference.

Migrations live at `api/migrations/` and run automatically on `api` container start (idempotent).

### Schema sketch

The static-artifact dataset maps cleanly to a few tables. Detailed columns ship with the implementation; this is the shape:

```sql
CREATE TABLE states (
  key TEXT PRIMARY KEY,
  fips TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  bounds GEOMETRY(Polygon, 4326) NOT NULL
);

CREATE TABLE tracts (
  geoid TEXT PRIMARY KEY,
  state_key TEXT REFERENCES states(key),
  geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
  pop65plus INTEGER,
  -- Other ACS columns. Sparse-friendly via JSONB if shape stabilizes slowly.
  attrs JSONB
);

CREATE INDEX tracts_geom_gix ON tracts USING GIST (geom);
CREATE INDEX tracts_state_idx ON tracts (state_key);

CREATE TABLE facilities (
  id SERIAL PRIMARY KEY,
  state_key TEXT REFERENCES states(key),
  geom GEOMETRY(Point, 4326) NOT NULL,
  name TEXT NOT NULL,
  source TEXT,        -- 'dph' | 'npi' | 'cms'
  capacity INTEGER,   -- nullable when source = 'npi'
  attrs JSONB
);

CREATE INDEX facilities_geom_gix ON facilities USING GIST (geom);
CREATE INDEX facilities_state_idx ON facilities (state_key);

CREATE TABLE data_quality (
  state_key TEXT PRIMARY KEY REFERENCES states(key),
  adapter TEXT NOT NULL,
  tier TEXT NOT NULL,
  sources JSONB NOT NULL,
  last_refresh TIMESTAMPTZ NOT NULL,
  warnings JSONB NOT NULL
);
```

GIST indexes on geometry columns are the unlock — bbox queries become `geom && ST_MakeEnvelope(...)`, distance scoring becomes `ST_DWithin`.

### REST surface

Three endpoints. All read-only; ingest writes happen via direct DB connection from the cron, not via this API.

```
GET /facilities?bbox=<w,s,e,n>&state=<key>
  → FeatureCollection<Point, FacilityProperties>
  bbox is required when state is omitted; either filter caps result size.

GET /tracts?bbox=<w,s,e,n>&state=<key>
  → FeatureCollection<Polygon|MultiPolygon, TractProperties>
  Same filter rule. Tract shape is large; consider gzip + cache headers.

GET /score?bbox=<w,s,e,n>&weights=<json>
  → ScoredOpportunity[]
  Returns top-N tracts by composite score given the supplied weights.
  Server-side scoring is the differentiator vs static artifacts.
```

Auth: existing Azure Function password gate continues as the boundary. The API container sits behind it (or behind a small Azure Function/API Management proxy that forwards), preserving the security posture from Phases 1–3a. **No new auth surface in 3b.**

### Frontend integration

The frontend's data-fetch interface is the stable contract introduced in Phase 7 (`manifest-driven`). For 3b:

- `manifest.json` gains an optional `apiUrl` field.
- When present, the frontend's fetch layer routes `/facilities`, `/tracts`, and `/score` through the API rather than per-state JSON.
- Static-artifact path (3a) remains as fallback (offline dev, canonical export, last-resort if API is down).

The frontend swap is internal to the manifest-driven fetch interface. No component-level changes; no reroute of dependent code.

## Cloud deploy

### Default: Fly.io

- Accepts the same Docker image. Single registry, single CD path.
- Managed Postgres available with the PostGIS extension enabled.
- Scale-to-zero on the API container — when idle, no compute spend.
- Expected cost at this scale: **$0–5/mo**.

Configuration lives in `fly.toml`. Secrets (`BEACON_AUTH_TOKEN`, `POSTGRES_PASSWORD`) injected via `fly secrets`.

### Escape hatch: single-cloud Azure

When single-cloud Azure becomes a hard requirement (corporate procurement, data-residency, etc.):

- **API:** Azure Container Apps — runs the same Docker image, scales to zero, supports the same env-var contract.
- **DB:** Azure Postgres Flexible Burstable B1ms with the PostGIS extension enabled.
- **Cost:** ~$13/mo floor (Burstable B1ms is the smallest viable tier).
- The Azure Function password gate already lives in this cloud; routing through it is straightforward.

**Decision rule:** pick Fly.io unless single-cloud Azure becomes a hard requirement. Document the requirement in writing before flipping — "want to consolidate" alone doesn't justify the cost delta.

## Migration story

1. **3a operational** — cron publishes flat artifacts to Azure Blob; frontend reads via manifest.
2. **3b stand-up** — DB + API deploy alongside 3a; ingest gains a "publish to DB" step that runs in parallel with the static-artifact write. Both targets stay in sync for the migration window.
3. **Frontend cutover** — `manifest.apiUrl` is set; frontend fetch layer routes to API. Static artifacts continue publishing as fallback and canonical export format.
4. **Static-artifact retirement** (optional) — only when 3a is unambiguously redundant. The format remains supported as an offline export.

This sequencing means 3b deploys without any frontend or ingest disruption, and a regression in 3b is one config flip away from being rolled back.

## Testing

Phase 3b integration tests run against the real `postgis/postgis` container brought up by the same `docker-compose.yml` used in development — never mocked. Tests assert REST contract (`/facilities`, `/tracts`, `/score`) and PostGIS query correctness (bbox filtering, distance scoring) end-to-end.

A separate compose target (`docker-compose.test.yml` or a profile) brings up an isolated DB with seeded fixtures so tests don't collide with local dev data.

Concrete `/facilities`, `/tracts`, `/score` test cases ship with the implementation when triggered. Adapter contract tests from Phase 4 continue to gate the ingest side.

## What 3b does NOT include

These remain out of scope even when 3b is built:

- **Per-user auth.** The password gate is preserved; row-level security is a future concern.
- **Tenant isolation.** A multi-tenant model is a separate architectural decision triggered by a different need.
- **Write endpoints.** Ingest writes via direct DB connection; the API is read-only. If interactive editing becomes a need, that's a separate design.
- **Real-time streaming or sub-weekly refresh.** Weekly cron is the freshness contract for both 3a and 3b.
- **Time-series storage.** Latest-snapshot only, same as 3a.

## Cost expectations

- **Fly.io path:** $0–5/mo at this scale. Scale-to-zero means most idle time is free; queries are sporadic.
- **Azure path:** ~$13/mo floor (Burstable B1ms Postgres) + Container Apps (~$5/mo at low traffic). Total ~$15–20/mo.
- **Storage:** ~few GB on either platform. Negligible.
- **Egress:** GitHub Actions cron → DB write is internal. Frontend → API is gated by the password screen and the audience is the M&A team — single-digit users.

The Fly path stays under the consultant retainer's discretionary spend by an order of magnitude. The Azure path is still well within the same envelope; only choose it when consolidation is mandated.

---

*Phase 3b implementation is explicitly deferred. This document is the planning artifact; a concrete `./plans/phase-3b.md` (multi-phase tracer-bullet plan) ships when the trigger fires.*

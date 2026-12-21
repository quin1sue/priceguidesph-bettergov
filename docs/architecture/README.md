# Architecture Overview

> **Status:** Living document · **Last reviewed:** 2026-12-21

PriceGuides is a read-heavy public data platform. Ingestion is separated from serving: scheduled jobs and offline import scripts write to Cloudflare D1, while the API reads from D1 (or embedded datasets) and the Next.js frontend renders server-fetched data with client-side interaction.

---

## 1. Goals and constraints

**Goals**

- Publish Philippine price and economic data with clear provenance.
- Keep the public API fast and cheap to operate.
- Make ingestion repeatable and safe to re-run.
- Keep the system deployable on free/low-cost serverless infrastructure.
- Keep documentation and decisions in the repository so humans and agents share context.

**Constraints**

- Cloudflare Workers runtime (V8 isolates, Web APIs, limited CPU/subrequests).
- Cloudflare D1 (SQLite): strong for reads, single-writer characteristics; schema changes are forward-only in practice.
- Scraped sources can change HTML/PDF layout without notice.
- Some source data arrives as messy multi-row CSV headers, not clean tables.
- No authentication: all endpoints are public and read-only.
- No CI or automated test suite yet (see [roadmap](../roadmap.md)).

---

## 2. System context

```mermaid
flowchart LR
    subgraph Sources
        DA["DA price-monitoring<br/>PDFs"]
        GPP["GlobalPetrolPrices<br/>HTML"]
        DTI["DTI NCR CSV<br/>(manual)"]
        WB["World Bank WDI<br/>(embedded)"]
        DOH["DOH DPRI<br/>(embedded)"]
        FX["fxratesapi.com"]
    end

    subgraph Runtime
        FE["Next.js frontend<br/>Vercel"]
        API["Hono API<br/>Cloudflare Worker"]
        EDGE[("Cloudflare<br/>edge cache")]
        D1[("D1 / SQLite")]
        CRON["Cron Triggers"]
    end

    U[Users] --> FE
    FE -->|"fetch JSON"| API
    FE -->|"route handler"| FX
    API --> EDGE
    API --> D1
    CRON --> API
    API -->|"scrape"| DA
    API -->|"scrape"| GPP
    DTI -->|"import script"| D1
    WB --> API
    DOH --> API
```

### Component responsibilities

| Component | Responsibility |
| --- | --- |
| `frontend/` (Next.js) | Routing, SSR/RSC data loading, SEO metadata, client-side filtering/charts, FX proxy, PWA assets |
| `ekono-backend/` (Hono) | Public JSON API, edge caching, rate limiting, cron ingestion, PDF/HTML parsing, D1 access |
| Cloudflare D1 | System of record for market, cigarette, fuel, BN, and construction prices |
| Cloudflare Cache API | 1-hour edge cache for successful GET responses |
| Cloudflare Cron Triggers | Schedule market, cigarette, and fuel ingestion |
| DTI import scripts | Offline CSV → SQL upsert generation, applied with Wrangler |
| Embedded datasets | World Bank indicators and DOH drug prices served directly from the Worker bundle |

---

## 3. Runtime topology

### Frontend (Vercel)

- Next.js App Router with React Server Components.
- Server components fetch the Worker API and pass `initialData` to dynamically imported client components.
- `fetch(..., { next: { revalidate: 3600 } })` provides a one-hour Next.js data cache in addition to the Worker edge cache.
- `loading.tsx` files provide route-level loading UI; `DateFilter` drives navigation through `?year=&month=&date=`.
- `/api/fxrates` is a Next.js route handler that proxies and caches fxratesapi.com responses.

### Backend (Cloudflare Workers)

- Single Hono app exported with both `fetch` and `scheduled` handlers.
- Bindings: `MY_DB` (D1), `FREE_RATE_LIMITER` (Rate Limiting binding).
- Middleware order: **edge cache → CORS → rate limiter → route**.
- Cron handler switches on the exact cron string and runs each job via `ctx.waitUntil(runJob(...))`.
- Logs are enabled in `wrangler.jsonc` with 100% head sampling.

### Database (Cloudflare D1)

- SQLite database `ekono_db` (binding `MY_DB`).
- Two modeling styles:
  - Normalized hierarchies for scraped reports: `PriceGroup → PriceCommodity → PriceItem`, `FuelType → FuelSection → FuelItem`.
  - Wide, denormalized monthly read models for DTI imports: `MonthlyBnPrice`, `MonthlyConstructionPrice`.
- ISO date/period columns are the query and sort keys; raw source date text is preserved.

See [database.md](database.md) for the schema.

---

## 4. Request lifecycle

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js server
    participant C as Cloudflare edge cache
    participant R as Rate limiter
    participant H as Hono route
    participant D as D1

    B->>N: GET /bn-prices?date=2025-11-01
    N->>C: GET backend /bn-prices?date=...
    alt cache hit
        C-->>N: cached JSON (≤1 hour)
    else cache miss
        C->>R: forward request
        R->>R: key = pathname:CF-Connecting-IP
        alt over limit (70/min)
            R-->>N: 429 + Retry-After
        else allowed
            R->>H: next()
            H->>D: prepared SELECTs
            D-->>H: rows
            H-->>C: JSON 200
            C-->>N: JSON (stored for 1 hour)
        end
    end
    N-->>B: rendered HTML / RSC payload
    B->>B: client-side search, category filter, charts
```

**Important nuance:** the cache middleware is registered on `*` before CORS and the rate limiter. A cache hit is served without running the downstream middleware, so per-IP rate limiting applies to cache misses (origin work), not every request. This is documented in [ADR 0007](../decisions/0007-edge-caching-and-rate-limiting.md).

---

## 5. Caching layers

| Layer | Scope | TTL | Notes |
| --- | --- | --- | --- |
| Cloudflare Cache API | Worker GET responses | 1 hour | `priceguides-cache-v2`; caches 200 and 202 |
| Scraper module cache | Fuel scrape results | 15 minutes | Per Worker isolate; fallback when the source fails |
| Economic decoder cache | Parsed World Bank CSV | Isolate lifetime | `cachedData` module variable |
| Next.js data cache | Server-side fetch results | 1 hour | Most API clients use `revalidate: 3600`; FX uses 30 seconds |
| FX route cache | `/api/fxrates` | 15 minutes + CDN SWR | `Cache-Control: s-maxage=900, stale-while-revalidate=300` |

Consequences: new data can take up to one hour to appear; a cold Worker isolate re-parses embedded datasets; in-memory caches are not shared across isolates.

---

## 6. Data flow summary

```mermaid
flowchart LR
    S[Source] --> A{Ingestion path}
    A -->|"cron + scrape"| P[Parse / normalize]
    A -->|"manual CSV import"| Q[Generate upsert SQL]
    A -->|"embedded dataset"| E[Serve from memory]
    P --> DB[(D1)]
    Q --> DB
    DB --> API[Hono API]
    E --> API
    API --> FE[Next.js]
```

- **Scraped data** (DA, GlobalPetrolPrices) is fetched on a schedule, normalized, deduplicated, and inserted.
- **DTI CSV data** is transformed offline into idempotent upserts and applied with Wrangler.
- **Reference data** (World Bank, DOH) is bundled and decoded in the Worker.
- **FX rates** bypass the Worker and are proxied by the frontend.

Details: [data-pipelines.md](data-pipelines.md).

---

## 7. Quality attributes

| Attribute | Current approach | Trade-off |
| --- | --- | --- |
| Availability | Serverless frontend + Worker; old data remains if a scrape fails | Data can be stale; failures are only visible in logs |
| Performance | Edge cache, Next data cache, indexes, precomputed deltas | Up to 1-hour staleness |
| Integrity | ISO dates, parameterized queries, unique indexes on DTI tables | Market/fuel duplicate checks are not constraints yet |
| Cost | Free-tier friendly D1/Workers/Vercel | Large embedded datasets inflate Worker bundle |
| Security | Public read-only API, rate limiting, CORS GET-only, server-side FX key | Wildcard CORS and no auth are intentional |
| Maintainability | Typed TS, docs, ADRs, SDD specs | No automated tests or CI yet |

---

## 8. Deep dives

- [Backend](backend.md) — routes, middleware, cron, D1 access patterns.
- [Frontend](frontend.md) — App Router, data fetching, URL state, UI composition.
- [Data pipelines](data-pipelines.md) — every source end-to-end.
- [Database](database.md) — ERD, tables, indexes, migrations.
- [API reference](../api/README.md) — request/response contract.
- [Decisions](../decisions/README.md) — why the architecture looks like this.

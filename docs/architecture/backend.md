# Backend Architecture

> **Status:** Living document · **Last reviewed:** 2026-12-22

The backend is a Hono application on Cloudflare Workers. It exposes read-only JSON endpoints, serves two embedded reference datasets, and runs scheduled ingestion jobs against D1.

Entry point: `ekono-backend/src/index.ts`  
Configuration: `ekono-backend/wrangler.jsonc`

---

## 1. Runtime bindings

```ts
export type Bindings = {
  MY_DB: D1Database;          // Cloudflare D1
  FREE_RATE_LIMITER: RateLimit; // Workers Rate Limiting binding
};
```

`wrangler.jsonc` also configures:

- `compatibility_date: 2025-10-13` and `nodejs_compat`
- D1 database `ekono_db` (binding `MY_DB`, remote migrations directory `migrations/`)
- Cron triggers (see section 5)
- Observability logs with 100% head sampling

---

## 2. Middleware order

```ts
app.get("*", cache({
  cacheName: "priceguides-cache-v2",
  cacheControl: "max-age=3600",
  cacheableStatusCodes: [200, 202],
}));

app.use("/*", cors({
  origin: "*",
  allowMethods: ["GET"],
  allowHeaders: ["Content-Type", "Authorization"],
}));

app.use("/*", rateLimiter);
```

Order matters:

1. **Cache** — successful GET responses are stored for one hour. Cache hits return before downstream middleware.
2. **CORS** — wildcard origin, GET only.
3. **Rate limiter** — key is `${pathname}:${CF-Connecting-IP ?? "anonymous"}`, limit 70 requests per 60 seconds per path per IP. Returns `429` with `Retry-After: 60`.

Trade-off: cached responses are not rate-limited per IP because the limiter runs only on cache misses. See [ADR 0007](../decisions/0007-edge-caching-and-rate-limiting.md).

---

## 3. Route inventory

All routes are `GET`. There is no authentication. Full contracts are in [docs/api/README.md](../api/README.md).

| Route | Data source | Key behavior |
| --- | --- | --- |
| `/economic-indicator` | Embedded World Bank CSV | Filter by indicator code/name and optional year |
| `/economic-indicator/list` | Embedded World Bank CSV | List indicators with data from 2000 onward |
| `/drugprice` | Embedded DOH JSON | Group by first word of `DrugName`; returns 202 |
| `/market` | D1 (`PriceGroup`, `PriceCommodity`, `PriceItem`) | Latest or exact `report_date`; returns nested commodities/items |
| `/fuel-prices` | D1 (`FuelType`, `FuelSection`, `FuelItem`) | Latest or exact `report_date`; returns nested sections/items |
| `/bn-prices` | D1 (`MonthlyBnPrice`) | Latest or exact period; groups rows into category → commodity → items |
| `/bn-prices/dates` | D1 (`MonthlyBnPrice`) | Distinct periods, newest first |
| `/construction-prices` | D1 (`MonthlyConstructionPrice`) | Dynamic filters, count + pagination, grouped response |
| `/construction-prices/dates` | D1 (`MonthlyConstructionPrice`) | Distinct periods, newest first |

### Common query patterns

**Latest report**

```sql
SELECT id, category, date, report_date
FROM PriceGroup
WHERE category = ? AND report_date IS NOT NULL
ORDER BY report_date DESC
LIMIT 1;
```

Rows with `report_date IS NULL` are legacy/unparseable records and are excluded from “latest” selection.

**Exact report**

```sql
SELECT id, category, date, report_date
FROM PriceGroup
WHERE category = ? AND report_date = ?
LIMIT 1;
```

**Date list**

```sql
SELECT report_date
FROM PriceGroup
WHERE category = ? AND report_date IS NOT NULL
ORDER BY report_date DESC;
```

ISO `YYYY-MM-DD` strings sort chronologically, so no date functions are needed.

**Nested children**

Market and fuel handlers fetch the parent rows once, then fetch all child rows for the report in one bounded query (`WHERE ... IN (SELECT ... WHERE parent_foreign_key = ?)`), and attach children with `groupChildrenByParent()` (`src/lib/utils/group-children.ts`). Each successful request executes 4 D1 statements regardless of child count. BN and construction fetch one flat result set and group it in JS with `Map` (insertion order preserves SQL ordering).

**Construction filters**

```ts
const conditions = ["report_period = ?"];
const binds: (string | number)[] = [reportPeriod];

if (categoryParam) { conditions.push("product_category = ?"); binds.push(categoryParam); }
if (commodityParam) { conditions.push("commodity = ?"); binds.push(commodityParam); }
if (brandParam) { conditions.push("brand_name = ?"); binds.push(brandParam); }
if (searchParam) {
  conditions.push("(product_category LIKE ? OR commodity LIKE ? OR brand_name LIKE ? OR size LIKE ?)");
  const like = `%${searchParam}%`;
  binds.push(like, like, like, like);
}
```

`page` defaults to 1 (values below 1 are treated as 1 when computing the offset). `limit` defaults to 200 and is clamped to 1–500. The handler runs a `COUNT(*)` with the same `WHERE` clause, then a `SELECT ... LIMIT ? OFFSET ?`.

---

## 4. D1 access conventions

- Every request-path query uses `db.prepare(...).bind(...)`; values are never interpolated into SQL.
- `first<T>()` for a single row, `all<T>()` for lists.
- Error handling is per route: `try/catch`, `console.error`, JSON `{ error: "..." }` with status 500.
- Date input is validated with `isIsoDate()` before querying; invalid values return `400`.
- Missing data returns `404` with `{ message: "..." }` or `{ error: "..." }` depending on the route.

**Known performance gaps**

- Regex/semantic search in `/construction-prices` uses leading-wildcard `LIKE` and triggers both `COUNT(*)` and the page query.
- Cron inserts execute one D1 statement per row, sequentially.
- A failed multi-row insert can leave a partially written report because there is no transaction/batch wrapper.
- DTI page responses re-query the distinct report-period list instead of reusing a cached list.

Market and fuel N+1 queries were removed in Milestone 1 S1 ([spec 0001](../specs/0001-read-path-query-consolidation.md)). Remaining items are tracked in the [milestone plan](../milestones/0001-performance-and-data-access.md) and [roadmap.md](../roadmap.md).

---

## 5. Scheduled ingestion

`wrangler.jsonc`:

```jsonc
"triggers": {
  "crons": [
    "0 0 * * 2-6",
    "0 6-8 * * *",
    "30 7-9 * * *"
  ]
}
```

| Cron (UTC) | PHT | Job | Function |
| --- | --- | --- | --- |
| `0 0 * * 2-6` | Tue–Sat 08:00 | Fuel | `insertAllFuels` |
| `0 6-8 * * *` | Daily 14:00–16:00 | Market | `insertMarketData` |
| `30 7-9 * * *` | Daily 15:30–17:30 | Cigarette | `insertCigaretteData` |

The scheduled handler:

```ts
const cron = controller.cron.trim();
const runJob = async (name, job) => {
  try { console.log(`[${name}] success`, await job()); }
  catch (err) { console.error(`[${name}] failed`, err); }
};

switch (cron) {
  case "0 0 * * 2-6":
    ctx.waitUntil(runJob("Fuel Cron", () => insertAllFuels(env.MY_DB)));
    break;
  // ...
}
```

- `ctx.waitUntil` lets the scheduled invocation finish while the job continues.
- Each job is isolated by `try/catch`; one failure does not crash the handler.
- There is no automatic retry inside an invocation. Market and cigarette run three times per day, which acts as a retry window. Fuel runs once per scheduled day.
- Jobs are expected to be idempotent. See [ADR 0006](../decisions/0006-idempotent-ingestion.md).

Pipeline details: [data-pipelines.md](data-pipelines.md).

---

## 6. Embedded reference data

- `src/data/economic-indicators.ts` and `src/metadata/metadata-economic-indicators.ts` are CSV strings (roughly 1 MB each).
- `decodeEconomicIndicators()` parses them with PapaParse, joins metadata by `INDICATOR_CODE`, converts year columns to `{ year, value }[]`, and caches the result in a module variable.
- `src/data/drugprice.json` is imported directly and grouped per request.
- These datasets ship with the Worker, so deploys are self-contained, but bundle size and cold-start parsing are the cost. See [ADR 0008](../decisions/0008-embedded-reference-datasets.md).

---

## 7. Error handling and status codes

| Situation | Status | Shape |
| --- | --- | --- |
| Invalid date format | 400 | `{ "error": "date must use YYYY-MM-DD" }` |
| No report for requested date/category | 404 | `{ "message": "No ... data found ..." }` |
| Rate limit exceeded | 429 | `{ success: false, error: "Rate limit exceeded", status: 429 }` |
| Unexpected query/parsing failure | 500 | `{ "error": "Failed to fetch ..." }` |
| Drug price success | 202 | Metadata + grouped data |
| Other success | 200 | Endpoint-specific JSON |

There is no global error handler; each route is responsible for catching and shaping errors.

---

## 8. Extending the backend

Checklist for a new endpoint or dataset:

1. Write/approve a spec and, if the decision is durable, an ADR.
2. Add a numbered schema migration and indexes if new tables are needed.
3. Add types under `src/lib/types/`.
4. Add the parser/scraper under `src/services/functions/` and the orchestration under `src/lib/triggers/` (or an import script under `src/scripts/`).
5. Add the route in `src/index.ts` using prepared statements and boundary validation.
6. Update [API reference](../api/README.md) and [data sources](../data-sources.md).
7. Add the frontend API client, category mapping, and component if it is user-facing.
8. Update [database.md](database.md), [data-pipelines.md](data-pipelines.md), and the roadmap.
9. Verify locally with Wrangler and record evidence in the spec.

---

## 9. Related documents

- [System overview](README.md)
- [Database](database.md)
- [Data pipelines](data-pipelines.md)
- [API reference](../api/README.md)
- [Operations](../operations.md)
- [Security](../security.md)

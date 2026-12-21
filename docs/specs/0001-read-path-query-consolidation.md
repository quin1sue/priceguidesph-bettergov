# 0001: Read-path query consolidation (`/market`, `/fuel-prices`)

| Field | Value |
| --- | --- |
| **Status** | Verified |
| **Approved** | 2026-12-22 (user requested S0 and S1 in the same session) |
| **Owner** | Backend maintainer |
| **Created** | 2026-12-22 |
| **Last updated** | 2026-12-22 |
| **Milestone** | [Milestone 1 — S1](../milestones/0001-performance-and-data-access.md#s1--read-path-query-consolidation) |
| **Related ADRs** | [0003](../decisions/0003-normalized-price-hierarchy.md), [0007](../decisions/0007-edge-caching-and-rate-limiting.md) |
| **Related docs** | [Backend](../architecture/backend.md), [API](../api/README.md), [S0 baseline](../milestones/0001-s0-baseline.md) |

## 1. Summary

Replace the per-parent child queries in `GET /market` and `GET /fuel-prices` with a single bounded child query per route, grouped in JS. Response contracts, status codes, ordering, caching, and rate limiting stay unchanged.

## 2. Problem

- `/market` (`ekono-backend/src/index.ts:194-209`) fetches all commodities for a report, then executes one `PriceItem` query per commodity inside `Promise.all`. Request cost is `3 + N` D1 statements where `N` is the number of commodities.
- `/fuel-prices` (`ekono-backend/src/index.ts:270-288`) does the same for sections/items (`3 + S`).
- D1 round trips and Worker subrequest usage scale with report size, making larger reports slower and risking platform limits. `Promise.all` parallelizes latency but does not remove the N statements.

Baseline evidence is recorded in [the S0 baseline](../milestones/0001-s0-baseline.md).

## 3. Goals

- Make `/market` and `/fuel-prices` issue a constant number of D1 statements independent of commodity/section count.
- Keep the JSON response shapes, field values, ordering, status codes, and error messages equivalent.
- Preserve edge-cache and rate-limit middleware behavior from ADR 0007.
- Add unit test coverage for the extracted grouping helper and existing date-validation helpers used by these routes.

## 4. Non-goals

- No changes to `/bn-prices`, `/construction-prices`, `/economic-indicator*`, or `/drugprice`.
- No schema or index changes (existing FK indexes already cover the bounded queries).
- No change to ingestion/cron code (Milestone S2/S3).
- No change to cache TTLs or rate limits.

## 5. Users and use cases

| User/actor | Use case |
| --- | --- |
| Public API consumer | Fetch latest or dated market/fuel report with the same response as before |
| Worker operator | Predictable D1 statement count per request and lower subrequest usage |

## 6. Requirements

### Functional

- [x] `/market` returns the same `commodities` array: each commodity keeps `id`, `commodity`, and `items` (`specification`, `price`), including empty `items` arrays.
- [x] `/fuel-prices` returns the same `sections` array: each section keeps `id`, `name`, and `items` (`specification`, `value`), including empty `items` arrays.
- [x] Exact-date lookups, latest-date selection, `dateData`, 400 invalid-date responses, and 404 missing-data responses are unchanged.
- [x] `category=cigarette` on `/market` continues to work.

### Non-functional

- **Performance:** `/market` and `/fuel-prices` execute at most 4 D1 statements per successful request regardless of child count (lookup, date list, parent list, bounded child list).
- **Reliability:** Child rows cannot leak across parents; grouping handles parents with zero children.
- **Security:** All queries remain parameterized prepared statements with `.bind()`.
- **Observability:** Existing `console.error` and JSON error shapes remain unchanged.
- **Accessibility:** N/A (API only).

## 7. Design

### Data

No migration. Use existing indexes:

- `idx_commodity_group_id` and `idx_priceitem_commodity_id`
- `idx_fuelsection_fuel_id` and `idx_fuelitem_section_id`

Bounded child queries:

```sql
SELECT commodity_id, specification, price
FROM PriceItem
WHERE commodity_id IN (SELECT id FROM PriceCommodity WHERE group_id = ?)
```

```sql
SELECT section_id, specification, value
FROM FuelItem
WHERE section_id IN (SELECT id FROM FuelSection WHERE fuel_id = ?)
```

Group children by parent id in JS with a reusable helper (`ekono-backend/src/lib/utils/group-children.ts`), then map parents in their existing order so parent ordering is preserved. Items are appended in query order per parent.

### API

No contract changes. Documentation updated to describe constant-query behavior instead of the N+1 pattern.

### UI

None.

### Operations

None. Local fixture and verification commands live in [the S0 baseline](../milestones/0001-s0-baseline.md).

## 8. Acceptance criteria

- [x] Given a market report with N commodities, when `/market` is requested, then it returns the same JSON as the baseline fixture and executes 4 D1 statements, not `3 + N`.
- [x] Given a fuel report with S sections, when `/fuel-prices` is requested, then it returns the same JSON as the baseline fixture and executes 4 D1 statements, not `3 + S`.
- [x] A parent with zero children still appears with `items: []`.
- [x] `400` invalid date and `404` missing data responses are unchanged.
- [x] `EXPLAIN QUERY PLAN` shows the bounded child queries use the FK indexes.
- [x] Unit tests for the grouping helper and existing report-date validation pass.
- [x] Architecture/API docs, milestone slice status, and spec verification evidence are updated.

## 9. Verification plan

```bash
# Backend
cd ekono-backend
pnpm exec tsc --noEmit
pnpm test
```

Manual/local verification (fixture in `ekono-backend/fixtures/market-fuel-baseline.sql`):

- Seed local D1 and run `wrangler dev` as documented in the S0 baseline.
- Fetch the eight baseline cases (market latest/older/missing/invalid; diesel latest/older; gasoline; kerosene missing) and compare JSON and status codes to the baseline snapshots.
- Run `EXPLAIN QUERY PLAN` for the bounded queries.

## 10. Rollout and rollback

- No migration or data change. Deploy with the next backend release.
- Rollback is a revert of the code change; no data cleanup required.

## 11. Tasks

- [x] Write/approve spec
- [x] Add grouping helper + unit tests
- [x] Consolidate `/market` query path
- [x] Consolidate `/fuel-prices` query path
- [x] Add unit test setup and report-date tests (existing problem-free code)
- [x] Verify with local fixture, type-check, and test run
- [x] Update docs/API/milestone status and record verification evidence
- [x] Status → Verified

## 12. Open questions

| Question | Owner | Resolution |
| --- | --- | --- |
| Row order from the bounded child query: rely on SQLite index order or add explicit ordering? | Backend | Resolved: keep queries without explicit `ORDER BY` (matching prior behavior) and verify against the fixture; preserve parent order via the grouping helper. |

## 13. Verification evidence

Recorded 2026-12-22 on local machine (Node v26.15.1, pnpm 12.30.1, Vitest 5.1.2, TypeScript 5.9.3):

1. **`pnpm test` in `ekono-backend/`** — passed: 2 test files, 11 tests.
   - `src/lib/utils/group-children.test.ts`: parent/child attachment, empty parents, orphan children, numeric parent ids.
   - `src/lib/utils/report-date.test.ts`: `normalizeReportDate` / `isIsoDate` valid and invalid cases (existing code used by these routes).
2. **`pnpm exec tsc --noEmit` in `ekono-backend/`** — passed with no errors.
3. **Local API comparison against baseline** — seeded `ekono-backend/fixtures/market-fuel-baseline.sql` into local D1 and queried `wrangler dev` on port 8790. All 8 baseline cases (market latest/older/404/400; Diesel latest/older; Gasoline; Kerosene 404) returned the same status code and deep-equal JSON; response byte sizes matched the baseline (621 / 348 / 55 / 36 / 586 / 374 / 363 / 32). `category=cigarette` smoke check returned `200`, name `Cigarette Price`, empty `commodities` (fixture has no cigarette commodities).
4. **Query count** — each successful `/market` and `/fuel-prices` request now runs 4 D1 statements (group/fuel lookup, date list, parent list, bounded child query), independent of child count.
5. **`EXPLAIN QUERY PLAN`** — the bounded child queries use the FK indexes:
   - Market: `SEARCH PriceItem USING INDEX idx_priceitem_commodity_id (commodity_id=?)` + `LIST SUBQUERY` → `SEARCH PriceCommodity USING INDEX idx_commodity_group_id (group_id=?)`.
   - Fuel: `SEARCH FuelItem USING INDEX idx_fuelitem_section_id (section_id=?)` + `LIST SUBQUERY` → `SEARCH FuelSection USING INDEX idx_fuelsection_fuel_id (fuel_id=?)`.
6. **Scope note** — no schema, cron, cache, rate-limit, or remote D1 changes were made; verification was local only and there is no CI.
7. **Frontend compatibility and regression (2026-12-22)** — verified against the actual frontend types and components:
   - `pnpm exec tsc --noEmit`, `pnpm run lint`, and `pnpm run build` in `frontend/` passed (Next.js 16.2.6 production build).
   - JSON contract checks passed for `/market` (latest and dated), cigarette (`/market?category=cigarette`), and `/fuel-prices` for Diesel, Gasoline, Kerosene, and LPG, covering every field consumed by `MainJson`/`FuelTypePrice` and their table components (`success`, `name`, `description`, `date`, `reportDate`, `sourceDate`, `dateData`, `commodities`/`items`, `sections`/`items`, including empty `items` arrays).
   - `next start` connected to the local Worker (`NEXT_PUBLIC_BACKEND_URL=http://127.0.0.1:8787`): SSR rendered `/daily-price-index` (latest and dated), `/cigarette-index`, `/diesel`, `/gasoline`, `/kerosene`, and `/lpg` with the seeded values. Missing-date requests (`/daily-price-index?date=2020-01-01`, `/diesel?date=2020-01-01`) rendered the error UI without crashing.
   - Adversarial ordering check (parent/section/child IDs ordered opposite to insertion order, plus empty parents) matched the old per-parent query results and item ordering. `EXPLAIN QUERY PLAN` still showed the expected FK indexes.
   - Pre-existing type drift found while checking frontend expectations (not introduced or changed by S1): `FuelItemType` declares a required `id` that `/fuel-prices` does not return (the UI falls back to an index key), while `MainJson`/`FuelTypePrice` declare fields the backend does not send (`id`/`error`/`status`/`category` and `error`/`status`); runtime consumers only rely on returned fields and the fetch wrappers' error shape. Follow up separately if strict type parity is desired.

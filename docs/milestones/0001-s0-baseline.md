# Milestone 1 — S0 Baseline and measurement recipe

| Field | Value |
| --- | --- |
| **Status** | Completed — baseline recorded before S1 changes |
| **Created** | 2026-12-22 |
| **Last updated** | 2026-12-22 |
| **Milestone** | [Milestone 1: Performance and data-access hardening](0001-performance-and-data-access.md) |

## 1. Environment and fixture

- Local only: `wrangler` 4.130.0, local D1 (`ekono_db`), Node v26.15.1, pnpm 12.30.1.
- Migrations applied locally: `0003`–`0006`.
- Deterministic fixture: [`ekono-backend/fixtures/market-fuel-baseline.sql`](../../ekono-backend/fixtures/market-fuel-baseline.sql).
  - **Market latest** (`2026-11-15`): 3 commodities (`Rice` with 2 items, `Fish` with 3 items, `No Items Commodity` with 0 items).
  - **Market older** (`2026-10-15`): 1 commodity with 1 item.
  - **Diesel latest** (`2026-11-15`): 3 sections (`analytics` with 2 items, `generalInfo` with 1 item, `emptySection` with 0 items).
  - **Diesel older** (`2026-10-15`): 1 section with 1 item.
  - **Gasoline** (`2026-11-15`): 1 section with 1 item.
  - **Cigarette** (`2026-11-15`): 1 group (for `/market?category=cigarette`).

## 2. Reproduce

```bash
cd ekono-backend
pnpm exec wrangler d1 migrations apply ekono_db --local
pnpm exec wrangler d1 execute ekono_db --local --file=fixtures/market-fuel-baseline.sql
pnpm exec wrangler dev --port 8790 --local
```

Then request the endpoints (use a unique query parameter or wait for cache TTL when comparing before/after because the Worker edge cache stores GET responses for one hour):

```bash
curl "http://localhost:8790/market?category=market"
curl "http://localhost:8790/market?category=market&date=2026-10-15"
curl "http://localhost:8790/market?category=market&date=2020-01-01"
curl "http://localhost:8790/market?category=market&date=2026-13-40"
curl "http://localhost:8790/fuel-prices?category=Diesel"
curl "http://localhost:8790/fuel-prices?category=Diesel&date=2026-10-15"
curl "http://localhost:8790/fuel-prices?category=Gasoline"
curl "http://localhost:8790/fuel-prices?category=Kerosene"
```

## 3. Baseline measurements (before S1)

### D1 statements per request

Counted from the handler code before S1 (`ekono-backend/src/index.ts:153-308`):

| Route | Statements | Scaling |
| --- | --- | --- |
| `/market?category=market` (latest, N=3 commodities) | 6 | `3 + N`: group lookup, date list, commodities, one item query per commodity |
| `/market?...&date=2026-10-15` (N=1) | 4 | `3 + N` |
| `/fuel-prices?category=Diesel` (latest, S=3 sections) | 6 | `3 + S`: fuel lookup, date list, sections, one item query per section |
| `/fuel-prices?...&date=2026-10-15` (S=1) | 4 | `3 + S` |
| Invalid date / missing report (404/400) | 1 (invalid date returns before query) / 1 (404 after group lookup) | — |

### HTTP response snapshots

Recorded with the fixture above before S1 (request included a cache-busting `_base=1` parameter):

| Case | Status | Body bytes |
| --- | --- | --- |
| Market latest | 200 | 621 |
| Market older | 200 | 348 |
| Market missing date | 404 | 55 |
| Market invalid date | 400 | 36 |
| Diesel latest | 200 | 586 |
| Diesel older | 200 | 374 |
| Gasoline latest | 200 | 363 |
| Kerosene missing | 404 | 32 |

### `EXPLAIN QUERY PLAN` (baseline)

Baseline per-child queries use the FK indexes:

```text
SEARCH PriceCommodity USING INDEX idx_commodity_group_id (group_id=?)
SEARCH PriceItem USING INDEX idx_priceitem_commodity_id (commodity_id=?)
SEARCH FuelSection USING INDEX idx_fuelsection_fuel_id (fuel_id=?)
SEARCH FuelItem USING INDEX idx_fuelitem_section_id (section_id=?)
```

## 4. Post-S1 verification

After S1 implementation, the same fixture and endpoints must produce equivalent JSON with:

- `/market` and `/fuel-prices` issuing a constant **4 D1 statements** (group/fuel lookup, date list, parent list, bounded child query), independent of commodity/section count.
- Index usage confirmed via `EXPLAIN QUERY PLAN` for the bounded child query:

```text
SEARCH PriceItem USING INDEX idx_priceitem_commodity_id (commodity_id=?)
LIST SUBQUERY 1
SEARCH PriceCommodity USING INDEX idx_commodity_group_id (group_id=?)
```

```text
SEARCH FuelItem USING INDEX idx_fuelitem_section_id (section_id=?)
LIST SUBQUERY 1
SEARCH FuelSection USING INDEX idx_fuelsection_fuel_id (fuel_id=?)
```

- 400/404 status codes and body shapes unchanged.

### Verification evidence

Recorded in [the S1 spec](../specs/0001-read-path-query-consolidation.md#13-verification-evidence) after implementation.

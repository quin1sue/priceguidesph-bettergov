# ADR 0005: Wide, denormalized monthly tables for DTI datasets

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective; BN/construction landed September 2026)
- **Deciders:** PriceGuides maintainers
- **Related:** [Database](../architecture/database.md), [Data pipelines](../architecture/data-pipelines.md), [Migrations 0005/0006](../../ekono-backend/migrations/)

## Context

The DTI Basic Necessities (BN) and Construction Materials datasets are monthly, tabular, and query-heavy:

- Filter by report period, category, commodity, brand, and free-text search.
- Sort by category/commodity/brand.
- Paginate large result sets.
- Display current price, previous month, month change, three months ago, and three-month change.

The source CSV already provides one row per product per period with precomputed changes. A normalized fact/dimension model would require joins on every public request.

## Decision

Store each DTI dataset in a wide, denormalized table:

- `MonthlyBnPrice`
- `MonthlyConstructionPrice`

Each row contains the period metadata, product dimensions, prices, and precomputed changes. Uniqueness is enforced on the natural key:

```sql
UNIQUE(report_period, product_category, commodity,
       COALESCE(brand_name, ''), COALESCE(specification, ''))
```

The import scripts generate `INSERT ... ON CONFLICT ... DO UPDATE` statements so re-imports update rather than duplicate.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Normalized fact/dimension model (periods, products, price facts) | More joins and complexity for a read-only public API; the dataset is already one row per product per period. |
| Compute month/three-month changes on read | Extra joins/lookups and repeated logic; the source already supplies the values. |
| JSON document per period | Hard to filter, sort, paginate, and index in SQL. |
| Separate table per month | Schema churn, awkward cross-period queries, and date lists. |

## Consequences

### Positive

- One indexed table per dataset for filtering, sorting, counting, and pagination.
- No joins on the hot read path.
- Changes are precomputed and consistent with the source.
- Simple API grouping (flat rows → category/commodity tree).

### Negative / trade-offs

- Period metadata and source fields are repeated on every row.
- Data can drift if a writer updates only some rows.
- The model is dataset-specific; adding a new DTI dataset means a new table unless it is generalized later.
- `LIKE '%term%'` search cannot use a normal index.

### Follow-ups

- Generalize into a shared commodity-price table if more DTI datasets arrive (Prime Commodities is the next candidate).
- Add server-driven pagination/filtering in the frontend.
- Consider FTS5 if search grows.

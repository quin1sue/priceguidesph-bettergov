# ADR 0003: Normalized parent/child tables for scraped reports

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective)
- **Deciders:** PriceGuides maintainers
- **Related:** [Database](../architecture/database.md), [Data pipelines](../architecture/data-pipelines.md)

## Context

DA market/cigarette reports and GlobalPetrolPrices pages are hierarchical:

- A report has many commodities; each commodity has many specification/price rows.
- A fuel report has many sections; each section has many label/value rows.

The data is written once per report and read as a nested structure. Repeating report metadata on every price row would duplicate dates and category names and create update anomalies.

## Decision

Use normalized parent/child tables with foreign keys:

```text
PriceGroup → PriceCommodity → PriceItem
FuelType → FuelSection → FuelItem
```

- Each table has a `TEXT` UUID primary key.
- Children reference parents with `ON DELETE CASCADE`.
- Foreign-key columns are indexed.
- Report date and category live on the parent.
- API handlers assemble the nested JSON response.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| One flat table per dataset with repeated report metadata | Duplication, larger rows, update anomalies, and awkward grouping. |
| Single JSON blob per report | Easy to write, but hard to query, index, filter by date, or evolve. |
| Fully generic entity/attribute/value table | Maximum flexibility but poor readability, weak typing, and complex queries. |

## Consequences

### Positive

- No duplicated report metadata.
- Clear integrity rules via foreign keys.
- Natural mapping to the source structure and API response.
- Easy to add new child rows without schema changes.

### Negative / trade-offs

- Reads need multiple queries or joins; current handlers use an N+1 pattern.
- More tables and insert statements per report.
- Partial writes are possible without a transaction/batch.

### Follow-ups

- Replace N+1 reads with joins or batched child queries.
- Wrap parent/child inserts in `db.batch()` or a transaction.
- Add unique constraints on `(category, report_date)` and `(name, report_date)`.

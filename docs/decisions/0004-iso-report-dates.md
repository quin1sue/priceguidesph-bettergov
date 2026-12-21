# ADR 0004: Add ISO `report_date` while preserving raw source dates

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective; migration 0004 landed September 2026)
- **Deciders:** PriceGuides maintainers
- **Related:** [Database](../architecture/database.md), [Migration 0004](../../ekono-backend/migrations/0004_normalize_report_dates.sql), [report-date.ts](../../ekono-backend/src/lib/utils/report-date.ts)

## Context

Source dates arrive in incompatible human formats:

- Fuel: descriptive prefix + `DD-Mon-YYYY`.
- Market: `Month D, YYYY`.
- Some legacy rows are blank or invalid.

Sorting, filtering, and date-picker generation need a consistent, validated representation. Parsing dates in every consumer (API, frontend, scripts) would duplicate logic and risk timezone/format bugs.

## Decision

- Add a nullable `report_date TEXT` column to `PriceGroup` and `FuelType`.
- Populate it with ISO `YYYY-MM-DD` values using deterministic SQL parsing in migration 0004.
- Preserve the original `date` text untouched for provenance.
- Leave ambiguous/invalid values `NULL`; never guess.
- Validate dates at ingestion with `normalizeReportDate()` and at the API boundary with `isIsoDate()`.
- Query and sort by `report_date`; add `(category, report_date DESC)` and `(name, report_date DESC)` indexes.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Parse raw dates on every read | Repeated logic, slower queries, no index-friendly sorting. |
| Overwrite the raw date column | Destroys provenance and makes debugging source issues harder. |
| Store Unix timestamps | Less readable, timezone ambiguity, awkward for date-only data. |
| Use SQLite date functions on raw strings | Source formats are inconsistent and not reliably parseable. |

## Consequences

### Positive

- Correct chronological sorting with a simple `ORDER BY`.
- Indexed equality/range filters.
- One canonical API format.
- Invalid legacy rows are visibly excluded instead of silently mis-sorted.

### Negative / trade-offs

- Rows with unparseable dates are invisible to “latest” queries.
- Two date fields must be kept in sync at write time (`date` raw, `report_date` normalized).
- SQL backfill logic is verbose and format-specific.
- Future source formats require a parser update.

### Follow-ups

- Add a check/constraint or write-path test that ensures new rows always have `report_date`.
- Audit legacy rows with `NULL` and either fix the source data or document them.

# ADR 0006: Make every ingestion path safe to re-run

- **Status:** Accepted (partially implemented)
- **Date:** 2026-12-21 (retrospective)
- **Deciders:** PriceGuides maintainers
- **Related:** [Data pipelines](../architecture/data-pipelines.md), [Database](../architecture/database.md), [Roadmap](../roadmap.md)

## Context

Ingestion can run more than once:

- Market and cigarette crons run three times per day as retries.
- Fuel crons can overlap or be retried manually.
- DTI CSV imports may be re-run after a correction.
- Operators may re-run a job after a source failure.

A non-idempotent pipeline creates duplicate reports or duplicate price rows, which corrupts “latest” queries and counts.

## Decision

Every ingestion path must be safe to re-run.

Current implementation:

| Pipeline | Mechanism |
| --- | --- |
| Market / cigarette | `SELECT` existing `PriceGroup` by `(category, report_date or date)` before insert |
| Fuel | `SELECT` existing `FuelType` by `(name, report_date or date)` before insert |
| BN / construction | Unique natural-key index + `ON CONFLICT ... DO UPDATE` |

Target state:

- Add unique constraints on `PriceGroup(category, report_date)` and `FuelType(name, report_date)`.
- Rely on conflict handling rather than read-then-insert checks.
- Wrap parent/child inserts in `db.batch()` or a transaction so a failed report is not partially written.
- Keep raw `date` and ISO `report_date` in the duplicate key during the transition.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Truncate and reload the table on every run | Destroys history, risks downtime, and is unsafe if a scrape fails mid-run. |
| Append-only ingestion with dedupe at read time | Duplicates accumulate; queries become more complex and slower. |
| Application-only duplicate checks | Race-prone under concurrent/overlapping runs. |
| Manual cleanup after duplicates | Operational burden and easy to forget. |

## Consequences

### Positive

- Cron retries and manual re-runs are safe.
- DTI corrections can be re-imported without duplicates.
- Data counts and “latest” selection remain trustworthy.

### Negative / trade-offs

- Market/fuel still have a race window because checks are not constraints.
- Partial reports are possible until inserts are batched/transactional.
- Duplicate checks query both raw and normalized dates during the transition, which adds a little write cost.

### Follow-ups

- Migration for unique constraints and cleanup of any existing duplicates.
- Batch inserts in triggers.
- Tests or a local script that runs each pipeline twice and asserts row counts.
- Update this ADR when the target state is fully implemented.

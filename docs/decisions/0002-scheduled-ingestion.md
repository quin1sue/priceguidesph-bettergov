# ADR 0002: Ingest via scheduled cron jobs instead of request-time scraping

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective)
- **Deciders:** PriceGuides maintainers
- **Related:** [Data pipelines](../architecture/data-pipelines.md), [Backend](../architecture/backend.md)

## Context

Market, cigarette, and fuel data come from external HTML pages and PDFs. Scraping and PDF parsing are slow, brittle, and subject to source rate limits. Users expect fast page loads and stable responses.

## Decision

Ingest on a schedule with Cloudflare Cron Triggers:

- Fuel: `0 0 * * 2-6` (Tue–Sat 08:00 PHT).
- Market: `0 6-8 * * *` (three daily attempts).
- Cigarette: `30 7-9 * * *` (three daily attempts).

Each job scrapes, parses, normalizes, deduplicates, and writes to D1. Public requests read only from D1 or embedded data; they never trigger a scrape.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Scrape on each API request | Slow, abusive to sources, and fails user requests when the source is down. |
| Scrape in the frontend | Exposes parsing logic and source access to the browser; CORS and reliability problems. |
| Manual ingestion only | Does not keep daily market/fuel data current. |
| Queue/worker pipeline (e.g., Cloudflare Queues) | More moving parts than needed for a few daily jobs; cron is sufficient at this scale. |

## Consequences

### Positive

- Fast, predictable read latency.
- Source failures do not break the public API; the last good report remains available.
- Multiple daily market/cigarette runs act as retries.
- Ingestion can be tested and debugged independently.

### Negative / trade-offs

- Data is stale between runs; combined with the one-hour edge cache, changes can take up to an hour to appear.
- Cron failures are silent unless logs are monitored.
- Fuel runs once per scheduled day; a failure waits for the next scheduled day.
- Scheduled jobs are not transactional yet, so partial writes are possible.

### Follow-ups

- Add alerting on cron failures.
- Add unique constraints and batch/transactional writes (see [ADR 0006](0006-idempotent-ingestion.md)).
- Document manual re-run procedures in [operations.md](../operations.md).

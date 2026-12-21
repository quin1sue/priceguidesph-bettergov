# ADR 0008: Bundle World Bank and DOH reference data with the Worker

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective)
- **Deciders:** PriceGuides maintainers
- **Related:** [Backend](../architecture/backend.md), [Data sources](../data-sources.md)

## Context

Two reference datasets are large, read-only, and updated infrequently:

- World Bank World Development Indicators CSV (~1 MB) plus metadata (~1.2 MB).
- DOH Drug Price Reference Index JSON (~117 KB).

They are not scraped on a schedule and do not change per request. The platform needs a simple, reliable way to serve them without introducing another ingestion pipeline.

## Decision

Bundle the datasets with the Worker:

- `src/data/economic-indicators.ts` and `src/metadata/metadata-economic-indicators.ts` as TypeScript CSV strings.
- `src/data/drugprice.json` as JSON.
- Parse World Bank data once per Worker isolate with PapaParse and cache the decoded array in a module variable.
- Serve DOH data from the bundled JSON and group it per request.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Store in D1 and query | Requires an import pipeline, schema, and migrations for data that is static per deploy. |
| Store in R2/KV | Adds a binding and fetch hop; useful at larger scale, but unnecessary now. |
| Fetch from the World Bank/DOH API at request time | External dependency, latency, rate limits, and availability risk. |
| Precompute a compact JSON artifact | Reduces bundle size and parse cost; a good future optimization, but more build tooling. |

## Consequences

### Positive

- No external dependency at request time.
- Versioned with the code; deploys are self-contained and reproducible.
- No schema/import work for static reference data.
- Parsing cost is paid once per isolate, not per request.

### Negative / trade-offs

- Worker bundle size is large; cold starts and deploy size are affected.
- Data updates require a code deploy.
- Each isolate parses the CSV on first use.
- The TypeScript CSV strings are hard to diff and review.

### Follow-ups

- Consider a build step that converts CSV to compact JSON or stores it in R2/KV.
- Measure cold-start impact and bundle size.
- Preserve `null` for missing yearly values (currently decoded as `0`).

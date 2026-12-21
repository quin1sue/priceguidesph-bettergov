# ADR 0001: Next.js frontend, Hono on Cloudflare Workers, D1 database

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective; decision made during initial build, October 2025)
- **Deciders:** PriceGuides maintainers
- **Related:** [System overview](../architecture/README.md), [Backend](../architecture/backend.md), [Frontend](../architecture/frontend.md)

## Context

PriceGuides is a public, read-heavy data platform with a small maintainer team and no dedicated infrastructure budget. It needs:

- SEO-friendly pages for public datasets.
- A low-cost API with predictable performance.
- Scheduled background ingestion.
- A relational store with SQL querying.
- Minimal operational overhead.

The initial build chose a split frontend/backend rather than a single monolith.

## Decision

- **Frontend:** Next.js App Router on Vercel, using React Server Components for initial data loading and client components for interaction.
- **Backend:** Hono on Cloudflare Workers, exposing read-only JSON endpoints and a scheduled handler.
- **Database:** Cloudflare D1 (SQLite), accessed through the `MY_DB` binding.
- **Edge services:** Cloudflare Cache API and the Workers Rate Limiting binding.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Next.js API routes as the only backend | Couples ingestion and public API to the frontend deployment; Workers cron, D1, cache, and rate-limit bindings are a better fit for background jobs and edge serving. |
| Express/Node server (Render, Railway, Fly.io) | More runtime operations, cold-start/scale management, and cost for a small public project. |
| PostgreSQL/Supabase | Stronger concurrency and SQL features, but adds a managed service and connection handling that the read-heavy workload does not require. |
| Static site + prebuilt JSON | Simple, but cannot support scheduled scraping, date filtering, or a queryable API. |

## Consequences

### Positive

- Low operational cost and no server patching.
- Global edge cache and rate limiting close to users.
- One language (TypeScript) across frontend and backend.
- D1 provides SQL, indexes, and migrations without a separate database server.

### Negative / trade-offs

- Workers runtime limits (CPU, subrequests, bundle size).
- D1’s single-writer characteristics constrain write concurrency.
- Split deployment: frontend and backend must be configured and deployed separately.
- Cloudflare-specific bindings make local emulation and portability less trivial.

### Follow-ups

- Document local D1 setup and cron testing in [development.md](../development.md) and [operations.md](../operations.md).
- Revisit the database choice if write concurrency or analytical queries outgrow D1.

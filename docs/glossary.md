# Glossary

> **Status:** Living document · **Last reviewed:** 2026-12-21

Domain and technical terms used in this repository.

## Domain

| Term | Meaning |
| --- | --- |
| **BN** | Basic Necessities; DTI-monitored everyday goods in NCR |
| **PC** | Prime Commodities; DTI nationwide dataset present but not yet implemented |
| **DTI** | Department of Trade and Industry |
| **DA** | Department of Agriculture |
| **DOH** | Department of Health |
| **DPRI** | Drug Price Reference Index (DOH) |
| **NCR** | National Capital Region (Metro Manila) |
| **SRP** | Suggested Retail Price |
| **WDI** | World Development Indicators (World Bank) |
| **FX** | Foreign exchange / currency rates |
| **Report date** | The date a price report applies to |
| **Report period** | The first day of a monthly report period (`YYYY-MM-01`) |
| **Prevailing price** | The monitored price in the source report, not necessarily a mandated price |

## Data and database

| Term | Meaning |
| --- | --- |
| **Normalization** | Organizing data to reduce duplication and dependency anomalies (parent/child tables, keys) |
| **Denormalization** | Deliberately duplicating data for read performance (wide reporting tables) |
| **Natural key** | A unique key derived from real data, e.g. period + category + commodity + brand |
| **Surrogate key** | A generated identifier, e.g. UUID `id` |
| **Upsert** | Insert or update on conflict |
| **Idempotent** | Safe to run more than once with the same result |
| **Provenance** | Where a value came from; preserved raw source text |
| **Migration** | Versioned schema change in `migrations/000N_*.sql` |
| **Data load** | Generated SQL that inserts/updates rows, not a schema migration |
| **D1** | Cloudflare’s serverless SQLite database |
| **SQLite** | Embedded relational database engine used by D1 |
| **FK** | Foreign key |
| **N+1 query** | Fetching a list, then one query per item; a performance anti-pattern |
| **ISO date** | `YYYY-MM-DD` format |
| **NULL** | Missing/unknown value; distinct from `0` |

## Platform and architecture

| Term | Meaning |
| --- | --- |
| **Worker** | Cloudflare serverless runtime (V8 isolate) |
| **Hono** | Lightweight web framework used by the backend |
| **Cron trigger** | Scheduled Worker invocation |
| **Cache API** | Cloudflare edge cache used by the Worker |
| **Rate limiting binding** | Cloudflare binding that enforces request quotas |
| **Isolate** | A Worker execution instance; module-level caches are per isolate |
| **Next.js App Router** | File-based routing with React Server Components |
| **RSC** | React Server Components |
| **ISR / revalidate** | Incremental static regeneration/data cache revalidation |
| **Route handler** | Next.js server endpoint (e.g. `/api/fxrates`) |
| **SSR** | Server-side rendering |
| **SEO** | Search engine optimization (metadata, canonical URLs, sitemap) |
| **PWA** | Progressive Web App (manifest, icons, installation) |

## Process

| Term | Meaning |
| --- | --- |
| **ADR** | Architecture Decision Record; immutable record of a durable decision |
| **SDD** | Spec-Driven Development; write and approve a spec before non-trivial implementation |
| **Spec** | Document defining problem, requirements, design, and acceptance criteria |
| **Definition of done** | Checklist that must pass before a change is considered complete |
| **Agent** | AI coding assistant operating in the repository under `AGENTS.md` rules |
| **Context loading** | The ordered set of docs an agent reads before changing code |

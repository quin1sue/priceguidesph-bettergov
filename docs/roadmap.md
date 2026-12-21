# Roadmap

> **Status:** Planning document · **Last reviewed:** 2026-12-22

This is a sequenced list of known gaps and candidate work, not a commitment or a schedule. Non-trivial items should become specs in [`docs/specs/`](specs/README.md) before implementation.

**Active milestone:** [Milestone 1 — Performance and data-access hardening](milestones/0001-performance-and-data-access.md) turns the 2026-12-22 review into slices S0–S9. Each slice needs its own `Approved` spec before implementation.

---

## 1. Principles

- Fix data integrity before adding features.
- Keep ingestion idempotent and observable.
- Prefer small, verifiable changes.
- Document decisions and contracts as part of the work.
- Do not break public API responses without a spec/ADR.

---

## 2. Now

| Item | Why | Notes |
| --- | --- | --- |
| **Milestone 1 performance slices** | Eliminate N+1 queries, overfetching, write amplification, and index mismatches from the 2026-12-22 review | S0 completed and S1 verified; S2–S9 planned in [milestones/0001-performance-and-data-access.md](milestones/0001-performance-and-data-access.md) |
| **Documentation baseline** | Give humans and agents reliable context | This change: `docs/`, ADRs, specs workflow, `AGENTS.md`, updated package READMEs |
| **Prime Commodities (PC) dataset** | The CSV already exists; users expect parity with BN | Needs spec, migration, importer, API, frontend category, sitemap |
| **Transactional/batched ingestion** | Prevent partial reports and reduce D1 calls | Use `db.batch()` for parent/child inserts |
| **Unique report constraints** | Close the duplicate race for market/fuel | `UNIQUE(category, report_date)` and `UNIQUE(name, report_date)` + conflict handling |
| **Construction pagination/filter wiring** | The API supports it; the UI does not use it | Send `page`, `limit`, `category`, `search` from the client; show page controls |
| **Sitemap coverage** | BN and construction pages are missing | Add both category URLs and any new categories |

---

## 3. Next

| Item | Why |
| --- | --- |
| **Tests + CI** | No automated verification today; add parser tests, API smoke tests, type-check/lint/build in CI |
| **Preserve `null` economic values** | Missing years currently become `0`, distorting charts |
| **Cache purge after ingestion** | TTL-only staleness of up to 1 hour |
| **Cron alerting** | Failures are only visible in logs |
| **Generalize DTI datasets** | Avoid a new wide table per dataset; consider a shared commodity-price model |
| **OpenAPI/contract generation** | Keep the API reference and frontend types in sync |
| **Search limits** | Bound `search` length and escape/validate `LIKE` wildcards |

---

## 4. Later

| Item | Why |
| --- | --- |
| Admin/import tooling | Reduce manual SQL and CSV handling |
| FTS5 for construction search | `LIKE '%term%'` will not scale |
| Retention/archival policy | Old reports accumulate indefinitely |
| API versioning | Needed before a breaking public change |
| Accessibility/performance audit | Public service quality |
| Source health dashboard | Visibility into scraper drift |
| Backup/restore drill | Prove recovery works |

---

## 5. Candidate specs

| Spec | Scope | Status |
| --- | --- | --- |
| [0001-read-path-query-consolidation.md](specs/0001-read-path-query-consolidation.md) | Milestone S1: remove N+1 in `/market` and `/fuel-prices` | Verified |
| `NNNN-report-uniqueness-and-dedupe.md` | Milestone S2: unique report constraints and duplicate-check cleanup | Not started |
| `NNNN-transactional-batch-ingestion.md` | Milestone S3: batched cron writes and resilient fuel orchestration | Not started |
| `NNNN-dti-index-and-query-tuning.md` | Milestone S4: DTI indexes, query shape, date-list reuse, search guardrails | Not started |
| `NNNN-indicator-payload-efficiency.md` | Milestone S5: lightweight indicator metadata/batch endpoints | Not started |
| `NNNN-dti-server-driven-filtering.md` | Milestone S6: server-driven construction and BN filters/pagination | Not started |
| `NNNN-static-payload-and-fetch-caching.md` | Milestone S7: drugprice precompute and frontend fetch/cache hygiene | Not started |
| `NNNN-data-correctness-follow-ups.md` | Milestone S8: null economic values, country filter, pagination edges | Not started |
| `NNNN-dti-import-and-storage-normalization.md` | Milestone S9: import batching and storage-normalization decision | Decision-gated |
| `NNNN-prime-commodities.md` | Ingest and expose the DTI nationwide PC CSV | Not started |
| `NNNN-testing-and-ci.md` | Test strategy, CI workflow, verification gates | Not started |

Create the spec file first, set status `Draft`, and get approval before implementation.

---

## 6. Known gaps (reference)

- No CI; backend has a small Vitest unit suite (started with Milestone S1).
- Market/fuel duplicate checks are not constraints; races possible.
- Scraped inserts are not transactional; partial reports possible.
- Sequential per-row inserts in cron jobs.
- Construction UI does not use server-side pagination/filters.
- Sitemap omits `bn-prices` and `construction-prices`.
- Economic indicator missing values decode as `0`.
- `drugprice` returns `202` (unconventional but intentional/cached).
- No cache purge after ingestion.
- No alerting on cron failures.
- Prime Commodities CSV is unused.
- Legacy `src/data/data-market.ts` is unused.
- Large embedded datasets increase bundle size and cold-start parse cost.

---

## 7. Recently completed

| Date | Change |
| --- | --- |
| 2026-12-22 | Milestone 1 S0 baseline recorded and S1 read-path query consolidation verified (`/market`, `/fuel-prices` now 4 D1 statements); added backend Vitest setup + unit tests |
| 2026-12-21 | Consolidated documentation under `docs/`; added architecture, ADRs, SDD specs, operations/security/development docs, and `AGENTS.md` |

---

## 8. Proposing work

1. Add or update a spec in `docs/specs/` with problem, scope, and acceptance criteria.
2. Link relevant ADRs and architecture docs.
3. Add the item to this roadmap with a status.
4. Get approval before implementation.
5. Update the roadmap when the item is verified or superseded.

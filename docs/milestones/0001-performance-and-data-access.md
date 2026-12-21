# Milestone 1: Performance and data-access hardening

| Field | Value |
| --- | --- |
| **Status** | In progress — S0 completed, S1 verified; S2–S9 planned |
| **Created** | 2026-12-22 |
| **Last reviewed** | 2026-12-22 |
| **Basis** | Read-only data retrieval/storage and performance review (2026-12-22) |
| **Related docs** | [Backend](../architecture/backend.md), [Frontend](../architecture/frontend.md), [Database](../architecture/database.md), [Data pipelines](../architecture/data-pipelines.md), [Roadmap](../roadmap.md), [Specs](../specs/README.md) |
| **Related ADRs** | [0003](../decisions/0003-normalized-price-hierarchy.md), [0004](../decisions/0004-iso-report-dates.md), [0005](../decisions/0005-denormalized-monthly-read-models.md), [0006](../decisions/0006-idempotent-ingestion.md), [0007](../decisions/0007-edge-caching-and-rate-limiting.md), [0008](../decisions/0008-embedded-reference-datasets.md) |

## 1. Purpose

Turn the 2026-12-22 review findings into an ordered set of independently shippable slices. The milestone reduces query fan-out, payload overfetching, write amplification, and storage/index mismatches before any further feature work.

This document is a plan, not an implementation approval. Every slice that changes schema, API, ingestion, or cross-layer behavior must have its own spec moved from `Draft` to `Approved` before code is written (see [SDD workflow](../specs/README.md)).

## 2. Milestone goals

1. Make hot read paths issue a constant number of D1 queries, independent of row/child counts.
2. Make ingestion batched, idempotent, and safe against partial reports.
3. Stop shipping full datasets to clients that only need summaries or one page.
4. Align indexes and server-side filtering with the queries and UI flows that actually exist.
5. Remove inconsistent frontend caching and unused data-fetching paths.
6. Resolve data-correctness defects uncovered while tracing retrieval/storage.

## 3. Non-goals and guardrails

- No new datasets or features (Prime Commodities stays a separate candidate).
- No breaking public API response change without a spec and, where durable, an ADR.
- Preserve edge-cache and rate-limit behavior from [ADR 0007](../decisions/0007-edge-caching-and-rate-limiting.md) unless a new ADR supersedes it.
- Preserve raw source dates and ISO `report_date` semantics from [ADR 0004](../decisions/0004-iso-report-dates.md).
- Any remote D1 migration, cleanup, or import needs explicit human approval.
- No slice is done until its spec, API/architecture docs, and verification evidence are updated.
- Keep each slice vertically shippable and within its approved spec.

## 4. Exit criteria

The milestone is complete when:

- [ ] All required slices (S0–S8) are verified, and S9 has a recorded implement/defer decision.
- [ ] `/market` and `/fuel-prices` D1 statement counts do not scale with commodity/section count.
- [ ] Market/fuel uniqueness is enforced by the database and ingestion is safe to retry after failure.
- [ ] Cron ingestion no longer issues one D1 round trip per row.
- [ ] Indicator search and the home dashboard no longer download unnecessary full series.
- [ ] Construction (and, if approved, BN) filters/pagination are server-driven and reachable from the UI.
- [ ] Composite indexes cover the DTI filter/sort paths; redundant date-list queries per page load are removed or cached.
- [ ] Frontend fetch caching is consistent across dataset clients and dead client fetch paths are removed or wired.
- [ ] Missing economic values and `/economic-indicator` country filtering behavior are corrected or explicitly documented.
- [ ] Before/after measurements are recorded for each slice that claims a performance improvement.

## 5. Slice map

| Slice | Outcome | Review findings addressed | Depends on | Spec required | Status |
| --- | --- | --- | --- | --- | --- |
| **S0** | Baseline metrics and repeatable measurement recipe | Verification gap; no automated suite | — | No (unless tooling code added) | Completed ([baseline](0001-s0-baseline.md)) |
| **S1** | Constant-query `/market` and `/fuel-prices` | P0-1 N+1 queries | S0 | Yes | Verified ([0001](../specs/0001-read-path-query-consolidation.md)) |
| **S2** | Database-enforced report uniqueness and index-friendly dedupe | P1-5 duplicate-check race and `OR date` scans | S0 | Yes | Planned |
| **S3** | Batched/transactional cron writes and resilient fuel orchestration | P0-2 per-row inserts, partial reports, serial scrapes | S2 | Yes | Planned |
| **S4** | DTI indexes, query shape, date-list reuse, search guardrails | P0-4 `LIKE` scan / duplicate counts, P1-7 indexes and redundant date queries | S0 | Yes (+ ADR if FTS/search strategy chosen) | Planned |
| **S5** | Economic indicator metadata/batch endpoints and payload reduction | P0-3 oversized list/home payloads, embedded decode cost, ignored `country` param | S0 | Yes | Planned |
| **S6** | Server-driven DTI filters/pagination in construction and BN UI | P0-4 API params unused, client-side filtering, pagination defects | S4 | Yes | Planned |
| **S7** | Static payload and frontend fetch/caching hygiene | P1-8 drugprice recompute, P2-9 cache inconsistency, duplicate fetch, dead provider | S0 | Yes (small) | Planned |
| **S8** | Data correctness follow-ups from review | Missing values as `0`, country filter contract, pagination/grouping edge cases | S5, S6 | Yes | Planned |
| **S9** | DTI import batching and storage-normalization decision | P1-6 non-transactional SQL files, duplicated period metadata, UUID keys | S4 (measurements) | Yes (+ ADR if schema changes) | Decision-gated |

### Dependency notes

- S0 first; it defines the measurements every later slice uses.
- S1, S5, and S7 can proceed in parallel after S0.
- S2 must land before S3; S4 should land before S6 because the UI will begin driving the filtered/sorted queries.
- S8 may be split into smaller specs if the null-value change is approved separately from the pagination edge cases.

---

## 6. Slice details

### S0 — Baseline and measurement recipe

**Goal:** Record the current cost of each hot path so improvements can be proven rather than asserted.

**Deliverable:** [S0 baseline and measurement recipe](0001-s0-baseline.md) with:
- Fixture: `ekono-backend/fixtures/market-fuel-baseline.sql` (local only).

- D1 statements per request for `/market`, `/fuel-prices`, `/bn-prices`, `/construction-prices`.
- D1 statements per cron run for market, cigarette, and each fuel.
- Response byte sizes for `/economic-indicator/list`, the home page's indicator calls, `/drugprice`, `/bn-prices`, and `/construction-prices`.
- Client payload sizes for the indicator search dropdown and DTI tables.
- Local procedure to seed D1 from migrations/import scripts and to inspect `EXPLAIN QUERY PLAN` for the key queries.
- Cold-start notes for the embedded economic dataset (observability logs or local timing).

**Acceptance:** measurements are reproducible from a clean local database and recorded with date/command used. No production behavior changes. **Status:** Completed — see [S0 baseline](0001-s0-baseline.md).

---

### S1 — Read-path query consolidation

**Goal:** Remove the N+1 query fan-out from `/market` and `/fuel-prices` without changing their response contracts or cache behavior.

**Findings addressed:** P0-1 — `ekono-backend/src/index.ts:194-209` (commodity → per-commodity items) and `index.ts:269-288` (fuel sections → per-section items), each preceded by fixed metadata queries.

**In scope:**
- Replace per-child queries with a join or bounded `WHERE ... IN (...)` query and group in JS, or equivalent single-round-trip access.
- Keep response fields, ordering, 404 messages, status codes, and edge-cache middleware unchanged.
- Confirm index usage for the consolidated query.

**Acceptance criteria:**
- D1 statements per request are constant and do not grow with commodity/section count.
- Responses are byte-for-byte equivalent to baseline fixtures for representative reports (including empty child lists).
- `EXPLAIN QUERY PLAN` shows the FK indexes from `0003_init.sql` are used.
- Architecture/API docs updated only if implementation notes or contracts change.

**Candidate spec:** [0001-read-path-query-consolidation.md](../specs/0001-read-path-query-consolidation.md) — **Verified** 2026-12-22 (also added the backend Vitest setup and unit tests for `report-date.ts`).

---

### S2 — Report uniqueness and duplicate-check cleanup

**Goal:** Enforce one report per category/name/date in the database and remove read-then-insert races and index-defeating legacy checks.

**Findings addressed:** P1-5 — duplicate checks at `market-triggers.ts:20-31`, `cigarette-triggers.ts:19-30`, and `diesel-triggers.ts:20-31` use `(report_date = ? OR date = ?)` and have no supporting unique constraint; concurrent runs can insert duplicates.

**In scope:**
- New numbered migration adding uniqueness for `PriceGroup(category, report_date)` and `FuelType(name, report_date)` (or an equivalent natural key), after identifying and cleaning any existing duplicates. Legacy raw `date` stays preserved per ADR 0004.
- Replace duplicate checks with conflict-safe upserts or conflict handling.
- Split any remaining legacy `date` lookup into separate index-friendly queries.
- Document the migration/backfill and require approval before any remote execution.

**Acceptance criteria:**
- Concurrent or repeated ingestion attempts for the same report cannot create duplicates.
- Existing rows with `report_date IS NULL` are handled explicitly (no silent loss).
- `EXPLAIN QUERY PLAN` shows the uniqueness lookup uses an index rather than a scan.
- Idempotency rule from ADR 0006 remains true and docs/database are updated.

**Candidate spec:** `NNNN-report-uniqueness-and-dedupe.md`

---

### S3 — Transactional batched ingestion and cron orchestration

**Goal:** Make scraper writes fast and all-or-nothing per report, and stop one failing fuel scraper from blocking the others.

**Findings addressed:** P0-2 — per-row sequential `await .run()` loops in `market-triggers.ts:35-57`, `cigarette-triggers.ts:34-58`, and `diesel-triggers.ts:33-55`; partial parent-only reports on mid-loop failure; serial scraping/inserting of LPG, diesel, gasoline, and kerosene in `diesel-triggers.ts:57-83`.

**In scope:**
- Batch parent/child inserts with `db.batch()` or chunked multi-row statements; document behavior when a report exceeds a batch limit.
- Ensure a failed run does not leave a report that later looks complete/duplicate and is skipped.
- Run independent fuel scrapers with isolated error handling (parallel where safe; log per-fuel failures and continue).
- Preserve cron schedules unless a spec/ADR explicitly proposes a change.
- Define what operators should see in logs when a report fails or partially rolls back.

**Acceptance criteria:**
- D1 statements per cron report are reduced from `O(rows)` to a small constant/chunk count.
- A forced mid-report failure leaves no committed partial report (or a documented, recoverable staging state).
- Re-running the same cron report is a safe no-op.
- One failed fuel scraper does not prevent the other fuels from ingesting; failure is clearly logged.
- Local invocation exercises each cron path against the local D1 seed.

**Candidate spec:** `NNNN-transactional-batch-ingestion.md`

---

### S4 — DTI index and query-shape tuning

**Goal:** Align indexes and query shapes with the filter/sort patterns used by BN and construction, and remove redundant metadata queries from page loads.

**Findings addressed:** P0-4 — construction `LIKE '%term%'` on four columns (`index.ts:522-528`) cannot use a B-tree index; `COUNT(*)` plus `SELECT ... LIMIT/OFFSET` (`index.ts:532-551`); P1-7 — missing composite indexes for BN/construction sort/filter paths, `SELECT DISTINCT report_period` repeated inside page endpoints (`index.ts:408-413`, `index.ts:583-588`) despite separate `/dates` endpoints; search input unvalidated/unbounded.

**In scope:**
- Add composite indexes covering `(report_period, product_category, commodity, brand_name)` (or the measured equivalents) for BN/construction filter and sort paths.
- Review whether `COUNT(*)` can be avoided or reused when callers do not paginate; keep pagination response shape backward compatible.
- Remove or cache the duplicated date-list query per page request.
- Bound/validate `search` length and escape `%`/`_` wildcards; decide whether FTS5 is adopted now or deferred, and record the decision.

**Acceptance criteria:**
- `EXPLAIN QUERY PLAN` shows index use for period + category/commodity/brand filters and avoids a temp sort for the default order (or documents why not).
- Date list is fetched once per request or served from a documented cache; response `dateData` stays correct.
- Overlong/invalid `search` returns the agreed 400 shape; wildcard behavior is documented and tested manually.
- API docs and database docs updated for any additive parameters or indexes.
- If FTS is chosen, an ADR records the decision; if deferred, record the trigger/threshold for revisiting.

**Candidate spec:** `NNNN-dti-index-and-query-tuning.md`

---

### S5 — Economic indicator payload efficiency

**Goal:** Stop downloading and re-filtering the entire indicator dataset for small UI needs, and make the `country` parameter behavior truthful.

**Findings addressed:** P0-3 — `/economic-indicator/list` returns every indicator with all years since 2000 (`index.ts:99-125`) while `indicator-search.tsx:24-35` uses only `slug`, `indicatorName`, and `category`; home page `fetchIndicators()` (`lib/api/economic-indicator.ts:18-31`) makes 9 parallel requests; `decodeEconomicIndicators()` (`eco-indicator.ts:70-129`) parses ~2.4 MB of embedded CSV per isolate; `/economic-indicator` ignores the `country` query param (`index.ts:52-67`, documented/used at `app/[category]/[indicator]/page.tsx:14`).

**In scope:**
- Add a lightweight metadata endpoint (or compatible fields option) for indicator search.
- Add a batch-by-codes endpoint (or justify and document keeping parallel requests) for the home dashboard; keep existing endpoints backward compatible.
- Honor `country` or document and align callers/API docs if the dataset is PHL-only.
- Document the per-isolate decode cache and decide whether a compact precomputed artifact is needed in this milestone.

**Acceptance criteria:**
- Indicator search fetches only metadata fields and renders the same results/links.
- Home dashboard makes one request (if batch approved) or the parallel-request count is explicitly accepted/recorded.
- `country=PHL` behavior matches the API contract; no unintended country rows can leak through.
- Response size and cold-parse measurements improve against S0 and are recorded.
- Cache/TTL settings unchanged unless a spec/ADR updates them.

**Candidate spec:** `NNNN-indicator-payload-efficiency.md`

---

### S6 — Server-driven DTI filters and pagination

**Goal:** Make the construction and BN UIs use server-side filtering and pagination instead of filtering a single page or downloading a whole period.

**Findings addressed:** P0-4 — `fetchConstructionPrices` sends only `date` (`construction-get.ts:1-19`) while the component filters the first 200 rows client-side (`construction-prices.tsx:50-69`); `/bn-prices` has no server filter/pagination (`index.ts:369-380`) and `bn-prices.tsx:54-75` filters client-side; pagination page is reported unclamped (`index.ts:603`) and rows are grouped after slicing (`index.ts:540-581`).

**In scope:**
- Wire construction search/category/filters/pagination to the existing API with URL-driven state and accessible page controls.
- Add additive server-side filter/pagination parameters to `/bn-prices`, or record a decision that BN remains full-period; keep default responses backward compatible.
- Fix pagination metadata edge cases (clamped page) and decide/document grouping semantics across page boundaries.
- Use debounced search and keep loading/error/empty states.
- Remove client-side full-array search where the server now handles it.

**Acceptance criteria:**
- Changing filters/search/page sends the relevant query parameters and updates the URL; back/forward restores state.
- BN no longer downloads every row when only a page/filter is requested (if BN pagination approved).
- Construction pagination shows working previous/next controls; page values are clamped and consistent with `total`/`pages`.
- Empty/error/loading states and accessibility labels are preserved.
- API reference and frontend architecture docs updated.

**Candidate spec:** `NNNN-dti-server-driven-filtering.md`

---

### S7 — Static payload and frontend fetch/caching hygiene

**Goal:** Remove avoidable request-time CPU and make frontend caching/fetch code intentional.

**Findings addressed:** P1-8 — `/drugprice` runs a `reduce` grouping over 117 KB JSON per cache miss (`index.ts:127-150`); P2-9 — `fetchGasoline` (`petrol-get.ts:87-93`) and `fetchDrugPrice` (`market-get.ts:28-32`) omit `revalidate`; indicator detail fetches in both `generateMetadata` and page component rely implicitly on Next memoization (`app/[category]/[indicator]/page.tsx:27,51`); `IndicatorProvider`/`useIndicators` (`lib/context/indicator.tsx`) has no consumers.

**In scope:**
- Precompute drug-price grouping at build time or otherwise avoid per-request recomputation; preserve the `202` response contract documented in AGENTS/API docs.
- Align Next `revalidate` settings across dataset fetchers or document exceptions.
- Make the duplicate indicator fetch explicit (e.g., shared cached loader) or document the memoization relied on.
- Remove or wire the unused `IndicatorProvider`; keep `IndicatorSearch` intact.

**Acceptance criteria:**
- `/drugprice` response is identical to baseline and its route no longer performs the 117 KB grouping on a cache miss (or the remaining cost is documented and justified).
- Every dataset fetcher has an intentional, documented cache setting; no accidental uncached server fetches.
- No dead client-side fetch path remains for the indicators list.
- Type-check, lint, and build pass when frontend changes are made.

**Candidate spec:** `NNNN-static-payload-and-fetch-caching.md`

---

### S8 — Data correctness follow-ups from review

**Goal:** Fix behavioral defects found while tracing data retrieval/storage, without silently bundling them into performance slices.

**Findings addressed:** `eco-indicator.ts:108` converts missing yearly values to `0` despite `YearlyData.value: number | null` (worked around in `categorysection.tsx:11-15`) and the frontend Zod schema requires `number` (`functions/zod/economic-indicator.ts:4-7`); `/economic-indicator` ignores `country` (also covered in S5); construction pagination page/grouping edge cases (coordinated with S6).

**In scope:**
- Preserve `null` for missing values through decode → API → Zod/types → charts/UI, or record why `0` is retained.
- Align API docs/data-sources with the chosen missing-value semantics.
- Verify no chart/“latest value” regression when nulls are present.

**Acceptance criteria:**
- Missing years serialize consistently with the documented contract (`null` if approved).
- Zod schemas, frontend types, chart code, and tests/fixtures agree.
- Country filter behavior and pagination edge cases are either handled here or explicitly linked to S5/S6 specs.

**Candidate spec:** `NNNN-data-correctness-follow-ups.md`

---

### S9 — DTI import batching and storage-normalization decision *(decision-gated)*

**Goal:** Make manual DTI imports operate safely at scale and decide whether repeated period metadata should be normalized.

**Findings addressed:** P1-6 — generated import SQL files (`import-bn.ts:122-142,168`, `import-construction.ts:201-220,243`) are one statement per row with no transaction wrapper; `previous_period`, `three_months_ago_period`, `source`, and `source_file` repeat on every row in `0005`/`0006`; random-UUID text primary keys.

**In scope:**
- Measure table sizes/row counts and duplication from S0/S4 data.
- Wrap generated statements in transaction/batch-safe chunks, or document why `wrangler d1 execute --file` is acceptable at current scale.
- Decide via ADR whether to normalize period metadata into a period/meta table (preserving API responses and idempotent upserts) or retain the ADR 0005 denormalized read model.

**Acceptance criteria:**
- A recorded decision exists in the spec (and ADR if schema changes); if deferred, include the threshold that reopens it.
- Re-running an import file produces no duplicates and leaves no partial period on failure.
- If normalized, migration + importer + API join maintain byte-equivalent responses and verified query plans.
- Database and data-pipeline docs updated.

**Candidate spec:** `NNNN-dti-import-and-storage-normalization.md`

---

## 7. Traceability to the review

| Review item | Slice(s) |
| --- | --- |
| P0-1 N+1 queries in `/market`, `/fuel-prices` | S1 |
| P0-2 cron per-row inserts, partial reports, serial fuel scrapes | S3 (+ S2) |
| P0-3 oversized indicator list/home payloads, embedded decode cost | S5 |
| P0-4 construction API filters/pagination unused, `COUNT`+`SELECT`, `LIKE` scans, BN client filtering | S4, S6 |
| P1-5 read-then-insert duplicate races, `OR date` defeating indexes | S2 |
| P1-6 non-transactional import SQL, duplicated period metadata, UUID keys | S9 |
| P1-7 missing composite indexes, redundant date-list queries | S4 |
| P1-8 `/drugprice` grouping recomputed per cache miss | S7 |
| P2-9 frontend cache inconsistencies, duplicate indicator fetch, dead provider | S7 |
| Correctness: `country` ignored, missing economic values as `0`, pagination page/grouping edge cases | S5, S8, S6 |

## 8. Suggested execution order

1. **S0** baseline and measurement recipe.
2. **S1** read-path query consolidation (quick, visible win).
3. **S2 → S3** uniqueness then batched ingestion.
4. **S4** DTI indexing/query tuning, followed by **S6** server-driven DTI UI.
5. **S5** indicator payload efficiency, then **S8** correctness follow-ups.
6. **S7** static payload and frontend caching hygiene (can run in parallel with S1/S5 after S0).
7. **S9** decision-gated after S4 measurements.

## 9. Open questions

| Question | Owner | Resolution |
| --- | --- | --- |
| Should BN gain full server-side pagination or only server-side filtering? | Product/engineering | Open — decide in S6 spec |
| What is the exact batch endpoint contract for home-page indicators, and is there any external consumer of `/economic-indicator/list` relying on full `data`? | Backend | Open — verify before S5 |
| Is preserving `null` for missing economic values an approved API/UI change? | Product/engineering | Open — decide in S8 spec |
| Adopt FTS5 in S4 or defer with guarded `LIKE`? | Engineering | Open — decide in S4 spec/ADR |
| What are D1 batch/transaction size limits for the largest expected report PDFs? | Backend | Open — verify in S3 spec |
| Does row duplication in BN/construction justify normalization given current row counts? | Backend | Open — measure before S9 |
| Should baseline measurements be a script or documented manual `wrangler` checks? | Engineering | Resolved: documented manual `wrangler` checks plus local SQL fixture (see S0 baseline) |

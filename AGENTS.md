# AGENTS.md

Operating guide for AI coding agents (OpenCode, Codex, Claude Code, Cursor, Copilot, and similar tools) working in this repository.

This file is the **canonical entry point** for agents. Tool-specific instruction files, if added later, should point here rather than duplicate these rules.

---

## 1. Read order before changing code

1. This file (`AGENTS.md`).
2. [README.md](README.md) for the project overview.
3. [docs/README.md](docs/README.md) for the documentation map.
4. The architecture document for the area you will touch:
   - [Backend](docs/architecture/backend.md)
   - [Frontend](docs/architecture/frontend.md)
   - [Database](docs/architecture/database.md)
   - [Data pipelines](docs/architecture/data-pipelines.md)
5. Relevant ADRs in [docs/decisions/](docs/decisions/README.md).
6. The approved spec in [docs/specs/](docs/specs/README.md), if one exists.
7. [docs/development.md](docs/development.md) for commands and local setup.

If a spec and the code disagree, stop and surface the conflict. Do not silently choose one.

---

## 2. Repository map

```text
ekono-backend/                Hono API on Cloudflare Workers
  src/index.ts                Routes, middleware registration, scheduled handler
  src/lib/middleware/         Rate limiter
  src/lib/triggers/           Cron job orchestration and DB inserts
  src/lib/utils/              Date normalization helpers
  src/lib/types/              Backend types
  src/services/functions/     Scrapers, PDF parsers, economic decoder
  src/scripts/                CSV import generators and scraper debug script
  src/data/                   Embedded datasets + DTI CSV sources
  migrations/                 Schema migrations (0003+) and generated data-load SQL
  wrangler.jsonc              D1, cron, rate limit, observability bindings

frontend/                     Next.js 16 App Router on Vercel
  src/app/                    Routes, metadata, sitemap, robots, manifest
  src/app/api/fxrates/        FX proxy route handler
  src/components/custom/      Feature components
  src/components/ui/          shadcn/Radix primitives
  src/functions/              Shared types and Zod schemas
  src/lib/api/                Backend fetch clients
  src/lib/report-dates.ts     Date picker formatting
  src/lib/context/            Indicator context provider
```

---

## 3. Commands

Run commands from the package directory unless noted.

### Backend (`ekono-backend/`)

```bash
pnpm install
pnpm exec wrangler d1 migrations apply ekono_db --local   # first run
pnpm run dev                  # http://localhost:8787
pnpm run deploy               # Cloudflare deploy
pnpm run cf-typegen           # generate binding types
pnpm run import:bn            # generate migrations/YYYY_MM_bn.sql
pnpm run import:construction  # generate migrations/YYYY_MM_construction.sql
pnpm test                     # Vitest unit tests
pnpm exec tsc --noEmit        # type-check (TypeScript dev dependency)
```

### Frontend (`frontend/`)

```bash
pnpm install
pnpm run dev                  # http://localhost:3000
pnpm run lint
pnpm run build
pnpm exec tsc --noEmit        # type-check
```

The backend has a small Vitest unit test suite (`pnpm test` in `ekono-backend/`); there is **no CI and no frontend test suite yet**. Do not claim tests pass unless you actually ran a check. If you add tests, document the command in `docs/development.md`.

### Database (from `ekono-backend/`)

```bash
pnpm exec wrangler d1 migrations list ekono_db --local
pnpm exec wrangler d1 migrations apply ekono_db --local
pnpm exec wrangler d1 execute ekono_db --local --command="SELECT ..."
pnpm exec wrangler d1 execute ekono_db --local --file=migrations/2025_11_bn.sql
```

Replace `--local` with `--remote` only when explicitly authorized (see guardrails).

---

## 4. Non-negotiable rules

### Data and database

- **Dates:** `report_date` / `report_period` are ISO (`YYYY-MM-DD`). Keep the original source text in `date` for provenance. Never overwrite the raw source date to “fix” it.
- **Invalid dates:** return `NULL`, do not guess. `normalizeReportDate()` and `isIsoDate()` are the canonical validators.
- **SQL:** use D1 prepared statements with `.bind()` for request-path queries. Do not add string-interpolated SQL in the API.
- **Imports:** DTI import scripts generate SQL files; they are data loads, not schema migrations. Do not renumber them into the schema sequence.
- **Idempotency:** every ingestion path must be safe to re-run. Use existence checks or `ON CONFLICT ... DO UPDATE` with a natural key.
- **Schema changes:** add a new numbered migration in `ekono-backend/migrations/`; never edit an applied migration. Include indexes for new query paths and document the change in `docs/architecture/database.md`.
- **Remote data:** never run `--remote` migrations, imports, deletes, or updates without explicit human approval. Never drop or truncate a table as a convenience.

### API

- Keep response shapes backward compatible unless a spec and ADR approve a breaking change.
- Validate query parameters at the boundary. Dates must pass `isIsoDate()`; pagination values are clamped.
- Return the existing error shape (`{ success: false, error }` or `{ error }`) and the appropriate status code (400, 404, 429, 500).
- Preserve caching and rate-limit behavior unless the task explicitly changes it. Document any change to middleware order.
- Update [docs/api/README.md](docs/api/README.md) when an endpoint, parameter, response field, status code, or cache behavior changes.

### Frontend

- Keep server/client boundaries intentional. Fetch initial data in server components; use `"use client"` only for interactivity.
- Use the existing API clients in `src/lib/api/`; do not call the backend directly from random components.
- Use the shared types in `src/functions/` and Zod validation where a schema exists.
- Preserve URL-driven report-date navigation (`?year=&month=&date=`) and `loading.tsx` behavior.
- Match existing Tailwind/shadcn patterns. Do not introduce a second styling system.
- Keep metadata, canonical URLs, sitemap, and PWA files consistent when adding routes.

### General

- Do not commit `.env`, `.wrangler/`, `.next/`, `node_modules/`, or build artifacts.
- Do not expose `FXRATES_API_KEY` to the client or rename it to `NEXT_PUBLIC_*`.
- Do not change cron schedules, cache TTLs, or rate limits without an ADR update.
- Do not edit generated files or `pnpm-lock.yaml` by hand. Use pnpm.
- Treat uncommitted user changes as intentional. Never discard them to make your task easier.

---

## 5. Spec-Driven Development (SDD) workflow

Use SDD for any non-trivial change: new dataset, new endpoint, schema change, caching change, auth change, or UI feature with multiple states.

1. **Clarify** the problem and constraints. Ask rather than assume.
2. **Write or update a spec** in `docs/specs/` using [the template](docs/specs/template.md). Set status to `Draft`.
3. **Get approval** (status `Approved`) before implementation.
4. **Record durable decisions** as an ADR in `docs/decisions/` if the change is hard to reverse or affects architecture.
5. **Implement** in small increments. Keep the spec’s task list current.
6. **Verify** with the commands in section 3 and record evidence in the spec.
7. **Update docs** (architecture, API, data sources, operations, roadmap) in the same change.
8. **Set the spec status** to `Verified` when acceptance criteria pass, or `Superseded` if replaced.

Trivial fixes (typos, broken links, formatting, one-line bug fixes) do not require a spec, but still follow the rules above and update docs if behavior changes.

---

## 6. When to write an ADR

Write an ADR when a decision is:

- hard to reverse (database shape, hosting platform, public API contract),
- cross-cutting (caching, auth, rate limiting, ingestion strategy),
- likely to be questioned later (“why is this table denormalized?”), or
- a change from a previously recorded decision.

ADRs are immutable records. To change a decision, add a new ADR that supersedes the old one; do not rewrite history.

---

## 7. Definition of done

A change is done only when:

- [ ] The spec (if required) is updated and its acceptance criteria are met.
- [ ] Type-check passes (`pnpm exec tsc --noEmit` in the affected package).
- [ ] Frontend lint/build passes when frontend code changed.
- [ ] Backend behavior was exercised locally (route, cron logic, or script).
- [ ] No secrets or local state were added to git.
- [ ] Relevant docs were updated: architecture, API, data sources, database, operations, roadmap.
- [ ] An ADR was added or updated when a durable decision changed.
- [ ] The final response lists what changed, what was verified, and what remains.

---

## 8. Known pitfalls

- **Windows filesystem is case-insensitive.** Renames that only change case need a two-step `git mv` (for example `DOCS` → `docs-tmp` → `docs`).
- **`pnpm run import:*` writes SQL; it does not apply it.** The scripts print a command using the binding name `MY_DB`, but the database is named `ekono_db`. Run `wrangler d1 execute ekono_db --local --file=...` explicitly.
- **Generated import files are unnumbered** (for example `migrations/2025_11_bn.sql`). They are data loads. Schema migrations use the `000N_name.sql` sequence.
- **Duplicate protection is mixed.** Market/fuel use a read-then-insert check; BN/construction use a unique index plus upsert. A race is possible for market/fuel until unique constraints are added. See ADR 0006.
- **The Worker cache runs before CORS and the rate limiter.** Cache hits can bypass per-IP limiting. This is a documented trade-off, not an accident.
- **Embedded datasets are large** (`economic-indicators.ts` and metadata are roughly 1 MB each). Avoid importing them into request paths that do not need them; parsing is cached per Worker isolate.
- **`drugprice` returns HTTP 202**, not 200. It is included in `cacheableStatusCodes`; keep clients tolerant of both.
- **The construction API supports pagination and server-side filters, but the current frontend does not send them.** Do not assume the UI exercises the full API.
- **Sitemap coverage is incomplete.** `bn-prices` and `construction-prices` are not in `sitemap.ts` yet. See the roadmap.
- **No CI is configured.** The backend has a small Vitest unit suite (`pnpm test`); everything else is verified manually until the roadmap item lands.

---

## 9. Where to put documentation

| Content | Location |
| --- | --- |
| System overview and component boundaries | `docs/architecture/` |
| Durable technical decisions | `docs/decisions/NNNN-*.md` |
| Feature specs and acceptance criteria | `docs/specs/NNNN-*.md` |
| Milestone plans and slice breakdowns | `docs/milestones/NNNN-*.md` |
| API contracts | `docs/api/README.md` |
| Source provenance and caveats | `docs/data-sources.md` |
| Local setup and commands | `docs/development.md` |
| Deployment, cron, runbooks | `docs/operations.md` |
| Security posture | `docs/security.md` |
| Terminology | `docs/glossary.md` |
| Sequenced work and gaps | `docs/roadmap.md` |

If a fact is uncertain, mark it as an open question in the spec instead of presenting it as settled.

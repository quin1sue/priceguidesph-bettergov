# Development Guide

> **Status:** Living document · **Last reviewed:** 2026-12-22

Local setup, commands, imports, and verification for the PriceGuides monorepo.

There is no root package manager workspace file; run commands inside `ekono-backend/` or `frontend/`.

---

## 1. Prerequisites

- **Node.js 20.9+** (required by Next.js 16)
- **pnpm** (Corepack recommended: `corepack enable`)
- **Wrangler** is installed as a backend dev dependency; use `pnpm exec wrangler`.
- A Cloudflare account only for remote deploys.
- Windows, macOS, or Linux. Windows users: use PowerShell-compatible commands or Git Bash.

---

## 2. First-time setup

### Backend

```bash
cd ekono-backend
pnpm install
pnpm exec wrangler d1 migrations apply ekono_db --local
pnpm run dev
```

- Worker URL: `http://localhost:8787`
- Local D1 is emulated under `.wrangler/` (ignored by git).
- Cache and rate-limit bindings are emulated locally by Wrangler.

### Frontend

```bash
cd frontend
pnpm install
cp .env.example .env      # Windows: copy .env.example .env
pnpm run dev
```

- App URL: `http://localhost:3000`
- Point `NEXT_PUBLIC_BACKEND_URL` at the local Worker.

### Environment variables

| Variable | Example | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8787` | Worker base URL |
| `NEXT_PUBLIC_FE_DOMAIN` | `http://localhost:3000` | Public frontend origin; used by FX proxy and canonical URLs |
| `FXRATES_API_KEY` | `...` | Server-only; never expose to the browser |

Do not commit `.env`. The repository tracks `.env.example` only.

---

## 3. Backend scripts

From `ekono-backend/`:

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start Wrangler dev server |
| `pnpm run deploy` | Deploy with minification |
| `pnpm run cf-typegen` | Generate Cloudflare binding types |
| `pnpm run import:bn` | Generate SQL from a BN CSV |
| `pnpm run import:construction` | Generate SQL from a construction CSV |
| `pnpm test` | Run Vitest unit tests |
| `pnpm exec tsc --noEmit` | Type-check |

### DTI imports

```bash
cd ekono-backend

# Default file paths are built in; pass a path after -- to override
pnpm run import:bn -- src/data/bn_datasets/2025_11_NCR.csv
pnpm run import:construction -- src/data/construction_datasets/2025_11_NCR.csv
```

This writes `migrations/YYYY_MM_bn.sql` or `migrations/YYYY_MM_construction.sql`. It does **not** apply the SQL.

```bash
pnpm exec wrangler d1 execute ekono_db --local --file=migrations/2025_11_bn.sql
# --remote only with explicit approval
```

The generated files are data loads, not numbered schema migrations. Do not rename them into the `000N_` sequence.

---

## 4. Frontend scripts

From `frontend/`:

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Next.js dev server |
| `pnpm run lint` | ESLint |
| `pnpm run build` | Production build |
| `pnpm run start` | Serve the production build |
| `pnpm exec tsc --noEmit` | Type-check |

---

## 5. Verification checklist

Before finishing a change:

```bash
# Backend
cd ekono-backend
pnpm exec tsc --noEmit
pnpm test
# plus a manual route/script check when behavior changed

# Frontend
cd frontend
pnpm run lint
pnpm run build
```

Backend unit tests run with Vitest (`ekono-backend/src/**/*.test.ts`). There is **no CI and no frontend test suite yet**. Do not claim tests pass unless you ran them. If you add test commands, update this section and `AGENTS.md`.

### Local API verification fixture

`ekono-backend/fixtures/market-fuel-baseline.sql` is a local-only fixture for market/fuel read-path checks (never apply to remote). See the [S0 baseline](milestones/0001-s0-baseline.md) for commands and expected measurements.

### Manual API checks

With the backend running:

```bash
curl "http://localhost:8787/economic-indicator?indicator=SP.DYN.LE00.IN"
curl "http://localhost:8787/market?category=market"
curl "http://localhost:8787/fuel-prices?category=Diesel"
curl "http://localhost:8787/bn-prices"
curl "http://localhost:8787/construction-prices?page=1&limit=10"
```

On PowerShell, use `Invoke-RestMethod` or `curl.exe`.

---

## 6. Common tasks

### Add or change an endpoint

1. Spec + ADR if needed.
2. Update `src/index.ts` with a prepared statement and validation.
3. Update types and the [API reference](api/README.md).
4. Update frontend clients/types if consumed.
5. Verify locally.

### Add a category page

1. Backend endpoint and response type.
2. `frontend/src/lib/api/` client.
3. `frontend/src/functions/` type.
4. Client component in `src/components/custom/searchparams/`.
5. Register slug in `componentMap` and `fetcherMap`.
6. Update metadata, navigation/sidebar, sitemap, and docs.
7. Verify lint/build and navigation.

### Change the database schema

1. New numbered migration in `ekono-backend/migrations/`.
2. Indexes for new query paths.
3. Test with `wrangler d1 migrations apply ekono_db --local`.
4. Update [database.md](architecture/database.md) and the API docs.
5. Remote only with approval and a backup.

### Update documentation

- Living docs: update the “Last reviewed” line.
- ADRs: do not rewrite accepted records; add a new one.
- Specs: update status, tasks, and verification evidence.

---

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `no such table` in local API | Local D1 migrations not applied | `pnpm exec wrangler d1 migrations apply ekono_db --local` |
| Frontend shows fetch error | Worker not running or wrong `NEXT_PUBLIC_BACKEND_URL` | Start `pnpm run dev` in `ekono-backend`, check `.env` |
| `429` responses | Rate limit (70/min/path/IP) | Wait 60 seconds; check for request loops |
| Data looks stale | Edge/Next cache (up to 1 hour) | Wait, or use a different URL/date during development |
| FX route fails | Missing/invalid `FXRATES_API_KEY` | Set it in `frontend/.env` and restart |
| `pnpm run build` blocked by build scripts | pnpm v10 dependency approval | Use the `pnpm.onlyBuiltDependencies` list in `frontend/package.json`; approve intentionally |
| Case-only rename does not stick | Windows case-insensitive filesystem | Two-step `git mv` (`X` → `X-tmp` → `x`) |
| Import SQL fails | Generated file not applied, or wrong database | Check the printed command; use `ekono_db` |
| Cron job not firing locally | Wrangler does not run cron on plain `dev` | Use Wrangler’s scheduled-test mode; see [operations.md](operations.md) |

---

## 8. Conventions

- TypeScript strict mode in both packages.
- Backend: prepared statements, boundary validation, `try/catch` per route.
- Frontend: server components fetch, client components interact; `@/` alias.
- Dates: ISO in storage and APIs; format only at the UI edge.
- Documentation: relative links, Mermaid for flows, status + review date.
- Commits: keep docs and code for a behavior change together.

---

## 9. Related documents

- [AGENTS.md](../AGENTS.md)
- [Architecture overview](architecture/README.md)
- [API reference](api/README.md)
- [Operations](operations.md)
- [Security](security.md)

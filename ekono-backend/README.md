# ekono-backend

Hono API and scheduled ingestion for PriceGuides, running on Cloudflare Workers with D1 (SQLite).

> Full documentation lives in [`docs/`](../docs/README.md). This README covers local setup only.

---

## Stack

- [Hono](https://hono.dev/) on [Cloudflare Workers](https://workers.cloudflare.com/)
- [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite)
- [Cheerio](https://cheerio.js.org/) for HTML scraping
- [pdfjs-serverless](https://www.npmjs.com/package/pdfjs-serverless) for PDF parsing
- [PapaParse](https://www.papaparse.com/) for CSV parsing
- TypeScript

---

## Quick start

```bash
cd ekono-backend
pnpm install
pnpm exec wrangler d1 migrations apply ekono_db --local
pnpm run dev
```

The Worker runs at `http://localhost:8787`.

The local D1 database, cache, and rate limiter are emulated by Wrangler. Local state is stored under `.wrangler/` and is not committed.

---

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start Wrangler dev server |
| `pnpm run deploy` | Deploy to Cloudflare |
| `pnpm run cf-typegen` | Generate Cloudflare binding types |
| `pnpm run import:bn` | Generate SQL from a DTI BN CSV |
| `pnpm run import:construction` | Generate SQL from a DTI construction CSV |
| `pnpm test` | Run Vitest unit tests |
| `pnpm exec tsc --noEmit` | Type-check |

### DTI imports

```bash
pnpm run import:bn -- src/data/bn_datasets/2025_11_NCR.csv
pnpm run import:construction -- src/data/construction_datasets/2025_11_NCR.csv
```

The scripts write `migrations/YYYY_MM_bn.sql` or `migrations/YYYY_MM_construction.sql`. They do **not** apply the SQL:

```bash
pnpm exec wrangler d1 execute ekono_db --local --file=migrations/2025_11_bn.sql
# --remote only with explicit approval
```

Generated import files are data loads, not schema migrations.

---

## Structure

```text
ekono-backend/
├── fixtures/                   # Local-only verification SQL fixtures (never remote)
├── migrations/                 # 000N schema migrations + generated data loads
├── src/
│   ├── index.ts                # HTTP routes + scheduled handler
│   ├── data/                   # Embedded datasets + DTI CSV sources
│   ├── lib/
│   │   ├── middleware/         # Rate limiter
│   │   ├── triggers/           # Cron orchestration + inserts
│   │   ├── types/              # Backend types
│   │   └── utils/              # Date normalization, child grouping (+ unit tests)
│   ├── metadata/               # World Bank metadata CSV
│   ├── scripts/                # Import generators + scraper debug script
│   └── services/functions/     # Scrapers, PDF parsers, economic decoder
└── wrangler.jsonc              # D1, cron, rate limit, observability
```

---

## Bindings and schedules

`wrangler.jsonc` defines:

- D1 binding `MY_DB` → database `ekono_db`
- Rate-limit binding `FREE_RATE_LIMITER` (70 requests / 60 seconds / path / IP)
- Cron triggers (UTC):
  - `0 0 * * 2-6` — fuel (Tue–Sat 08:00 PHT)
  - `0 6-8 * * *` — market (daily 14:00–16:00 PHT)
  - `30 7-9 * * *` — cigarette (daily 15:30–17:30 PHT)
- Observability logs enabled

---

## Documentation

- [System architecture](../docs/architecture/README.md)
- [Backend architecture](../docs/architecture/backend.md)
- [Data pipelines](../docs/architecture/data-pipelines.md)
- [Database schema](../docs/architecture/database.md)
- [API reference](../docs/api/README.md)
- [Development guide](../docs/development.md)
- [Operations](../docs/operations.md)
- [Agent guide](../AGENTS.md)

Remote migrations and imports require explicit approval. See [operations.md](../docs/operations.md).

# PriceGuides PH

PriceGuides is a public economic and price-transparency platform for the Philippines, built by the [BetterGovPh](https://bettergov.ph) community. It collects, normalizes, stores, and publishes fuel prices, market prices, basic-necessity and construction-material prices, medicine prices, currency rates, and World Bank economic indicators.

- **Live site:** <https://price-guides.bettergov.ph>
- **Repository layout:** Next.js frontend + Hono/Cloudflare Workers API
- **Documentation:** [docs/README.md](docs/README.md)
- **Agent guide:** [AGENTS.md](AGENTS.md)

---

## What the platform covers

| Dataset | Source | Ingestion |
| --- | --- | --- |
| Daily market prices | Department of Agriculture (DA) price-monitoring PDFs | Scheduled scrape + PDF parse |
| Cigarette prices | DA price-monitoring PDFs | Scheduled scrape + PDF parse |
| Diesel, gasoline, kerosene, LPG | GlobalPetrolPrices | Scheduled HTML scrape |
| Basic necessities (BN) | DTI NCR monthly CSV | Local import script → D1 upsert |
| Construction materials | DTI NCR monthly CSV | Local import script → D1 upsert |
| Prime commodities (PC) | DTI nationwide CSV | **Not yet exposed** (dataset present) |
| Economic indicators | World Bank World Development Indicators | Embedded CSV, decoded in Worker |
| Drug prices | DOH Drug Price Reference Index | Embedded JSON |
| PHP exchange rates | fxratesapi.com | Next.js route proxy + cache |

The backend is the system of record for scraped and imported price data. Reference datasets (World Bank, DOH) are bundled with the Worker and served from memory.

---

## Architecture at a glance

```mermaid
flowchart LR
    U[Users] --> FE["Next.js App Router<br/>(Vercel)"]
    FE -->|"JSON over HTTPS"| API["Hono API<br/>(Cloudflare Worker)"]
    API --> EDGE[("Cloudflare edge cache<br/>1 hour")]
    API --> D1[("Cloudflare D1<br/>SQLite")]
    CRON["Cloudflare Cron Triggers"] --> API
    API -->|"scrape"| DA["DA price-monitoring<br/>PDFs"]
    API -->|"scrape"| GPP["GlobalPetrolPrices<br/>HTML"]
    FE -->|"proxy + cache"| FX["fxratesapi.com"]
```

- **Frontend:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, shadcn/Radix UI, Recharts.
- **Backend:** Hono 4 on Cloudflare Workers, Cloudflare D1 (SQLite), Cache API, Rate Limiting binding, Cron Triggers.
- **Data quality:** ISO `report_date` normalization, parameterized SQL, duplicate checks, idempotent upserts for DTI imports.

Deep dives:

- [System architecture](docs/architecture/README.md)
- [Backend](docs/architecture/backend.md)
- [Frontend](docs/architecture/frontend.md)
- [Data pipelines](docs/architecture/data-pipelines.md)
- [Database schema](docs/architecture/database.md)
- [API reference](docs/api/README.md)
- [Architecture decisions](docs/decisions/README.md)

---

## Repository layout

```text
priceguides/
├── README.md                  # This file
├── AGENTS.md                  # Operating guide for AI coding agents
├── docs/                      # Architecture, ADRs, specs, API, operations
├── ekono-backend/             # Hono API + cron jobs + D1 migrations
│   ├── migrations/            # Schema migrations and generated data loads
│   ├── src/
│   │   ├── index.ts           # HTTP routes + scheduled handler
│   │   ├── data/              # Embedded datasets and DTI CSV sources
│   │   ├── lib/               # Middleware, triggers, types, utilities
│   │   ├── metadata/          # World Bank metadata CSV
│   │   ├── scripts/           # CSV import and scraper debug scripts
│   │   └── services/          # Scrapers, PDF parsers, decoders
│   └── wrangler.jsonc         # D1, cron, rate-limit, observability config
└── frontend/                  # Next.js application
    ├── public/                # Icons, banners, PWA assets
    └── src/
        ├── app/               # App Router routes and route handlers
        ├── components/        # Custom + shadcn UI components
        ├── functions/         # Shared types and Zod schemas
        └── lib/               # API clients, dates, context, metadata
```

---

## Quick start

### Prerequisites

- Node.js 20.9 or newer (required by Next.js 16)
- [pnpm](https://pnpm.io/installation) (Corepack is recommended)
- A Cloudflare account only if you deploy the backend

### 1. Backend

```bash
cd ekono-backend
pnpm install
pnpm exec wrangler d1 migrations apply ekono_db --local
pnpm run dev
```

The Worker runs at `http://localhost:8787` by default.

Useful scripts:

```bash
pnpm run dev                 # wrangler dev (local D1, cache, rate limiter)
pnpm run deploy              # deploy to Cloudflare
pnpm run cf-typegen          # generate Cloudflare binding types
pnpm run import:bn           # CSV -> SQL for Basic Necessities
pnpm run import:construction # CSV -> SQL for Construction Materials
```

### 2. Frontend

```bash
cd frontend
pnpm install
cp .env.example .env
# edit .env with your values
pnpm run dev
```

The app runs at `http://localhost:3000`.

### Environment variables

| Variable | App | Purpose | Public? |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | Frontend | Base URL of the Hono API | Yes |
| `NEXT_PUBLIC_FE_DOMAIN` | Frontend | Public frontend origin, used for canonical URLs and the FX proxy | Yes |
| `FXRATES_API_KEY` | Frontend server | fxratesapi.com API key, used only in `/api/fxrates` | **No** |

See [docs/development.md](docs/development.md) for local D1 setup, imports, and verification commands.

---

## Development workflow

This repository is moving to **Spec-Driven Development (SDD)** for agentic and human contributors:

1. **Spec** the change in `docs/specs/` (problem, requirements, acceptance criteria).
2. Record durable technical decisions as ADRs in `docs/decisions/`.
3. Implement in small, verifiable increments.
4. Update docs, API reference, and the spec status with the code.
5. Verify with lint, type-check, and build before opening a PR.

Read [AGENTS.md](AGENTS.md) before using an AI coding agent on this repository.

---

## Data sources and attribution

Data is published for transparency and public awareness. Source terms and licenses vary; see [docs/data-sources.md](docs/data-sources.md) before redistributing or reusing a dataset.

Primary sources include the Department of Agriculture, Department of Trade and Industry, Department of Health, World Bank, GlobalPetrolPrices, and fxratesapi.com.

## Status

The platform is live. Documentation was consolidated in December 2026. Known gaps and proposed work are tracked in [docs/roadmap.md](docs/roadmap.md).

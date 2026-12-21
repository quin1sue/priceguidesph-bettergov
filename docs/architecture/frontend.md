# Frontend Architecture

> **Status:** Living document · **Last reviewed:** 2026-12-21

The frontend is a Next.js 16 App Router application deployed on Vercel. It renders server-fetched data for SEO and performance, then hands interactive tables and charts to client components.

Root: `frontend/`  
Config: `frontend/next.config.ts`, `frontend/tsconfig.json`

---

## 1. Technology

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, React Server Components) |
| UI runtime | React 19 |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS 4, `tw-animate-css` |
| Components | shadcn-style components on Radix UI primitives |
| Charts | Recharts |
| Validation | Zod |
| Icons | lucide-react, react-icons |
| Analytics | Vercel Analytics + Speed Insights |
| PWA | `manifest.ts`, installation page, generated icons/splash assets |

Path alias: `@/*` → `frontend/src/*`.

---

## 2. Route map

| Route | File | Rendering | Purpose |
| --- | --- | --- | --- |
| `/` | `src/app/page.tsx` | Server | Dashboard of curated World Bank indicators |
| `/[category]` | `src/app/[category]/page.tsx` | Server shell + client feature component | Dataset dashboards (market, fuel, BN, construction, FX, drugs, cigarettes) |
| `/[category]/[indicator]` | `src/app/[category]/[indicator]/page.tsx` | Server shell + client chart | World Bank indicator detail |
| `/about` | `src/app/about/page.tsx` | Server | Project and sources information |
| `/installation` | `src/app/installation/page.tsx` | Server | PWA installation instructions |
| `/api/fxrates` | `src/app/api/fxrates/route.ts` | Route handler | Proxy and cache fxratesapi.com |
| `/sitemap.xml` | `src/app/sitemap.ts` | Generated | Static + category URLs |
| `/robots.txt` | `src/app/robots.ts` | Generated | Crawler rules |
| `/manifest.webmanifest` | `src/app/manifest.ts` | Generated | PWA manifest |

`next.config.ts` rewrites `/indicator` to `/`.

### Category slugs

`src/app/[category]/page.tsx` maps slugs to components and fetchers:

| Slug | Component | Fetcher |
| --- | --- | --- |
| `daily-price-index` | `market.tsx` | `fetchMarket` |
| `cigarette-index` | `cigarette-daily.tsx` | `fetchCigarette` |
| `drug-price-index` | `drugprice.tsx` | `fetchDrugPrice` |
| `kerosene` | `dieseldashboard.tsx` | `fetchKerosene` |
| `diesel` | `dieseldashboard.tsx` | `fetchDiesel` |
| `gasoline` | `dieseldashboard.tsx` | `fetchGasoline` |
| `lpg` | `dieseldashboard.tsx` | `fetchLPG` |
| `currency-exchange` | `exchangeRate.tsx` | `fetchExchangeRates` |
| `bn-prices` | `bn-prices.tsx` | `fetchBnPrices` |
| `construction-prices` | `construction-prices.tsx` | `fetchConstructionPrices` |

Unknown slugs render `category-notfound.tsx`.

---

## 3. Rendering and data flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant SC as Server component
    participant API as API client
    participant W as Hono Worker
    participant CC as Client component

    B->>SC: request /bn-prices?date=2025-11-01
    SC->>SC: await params + searchParams
    SC->>API: fetchBnPrices(date)
    API->>W: GET /bn-prices?date=...
    W-->>API: JSON
    API-->>SC: typed data or { success: false, error }
    alt success
        SC->>CC: <Component key={date} initialData={...} />
        CC-->>B: interactive table
    else failure
        SC-->>B: <DashboardError />
    end
```

Key behaviors in `src/app/[category]/page.tsx`:

- `params` and `searchParams` are awaited (Next 16 async APIs).
- The component and fetcher are selected from maps; a missing entry renders `NotFound`.
- `initialData` is fetched on the server before rendering.
- `key={date ?? initialData.date}` remounts the client component when the report date changes, resetting local search/filter state.
- Client components are loaded with `next/dynamic` so each dashboard is code-split.

### API clients

| Client | Endpoint | Next.js cache |
| --- | --- | --- |
| `fetchIndicators` | 9 parallel `/economic-indicator?indicator=...` requests | `revalidate: 3600` |
| `fetchKerosene` / `fetchLPG` / `fetchDiesel` | `/fuel-prices?category=...` | `revalidate: 3600` |
| `fetchGasoline` | `/fuel-prices?category=Gasoline` | No explicit `next` option |
| `fetchMarket` | `/market?category=market` | `revalidate: 3600` |
| `fetchCigarette` | `/market?category=cigarette` | `revalidate: 3600` |
| `fetchBnPrices` | `/bn-prices` | `revalidate: 3600` |
| `fetchConstructionPrices` | `/construction-prices` | `revalidate: 3600` |
| `fetchDrugPrice` | `/drugprice` | No explicit `next` option; relies on Worker edge cache |
| `fetchExchangeRates` | Frontend `/api/fxrates` | `revalidate: 30` |

All API clients return `{ success: false, error }` on network/HTTP failure so server components can render an error state instead of throwing.

The indicator detail page validates the response with Zod (`ResultSchema.parse`) before rendering.

---

## 4. URL-driven date filtering

`src/components/custom/shared/date-filter.tsx`:

- Receives `dates` (available report dates) and `currentDate`.
- Builds Year → Month → Report date selects. Years sort descending; months sort ascending; report dates are formatted with `Intl.DateTimeFormat("en-PH", { timeZone: "UTC" })`.
- On change, it preserves existing search params and pushes `?year=&month=&date=` using `router.push` inside `startTransition`.
- `loading.tsx` provides the route-level fallback; the previous data remains visible while pending.
- Invalid or unsupported dates render an explanatory notice instead of controls.

This makes report selection shareable and back/forward-navigable, and lets the server component refetch for the new date.

---

## 5. Client-side interaction

| Component | Interaction |
| --- | --- |
| `market.tsx` | Accordion per commodity; filter by commodity |
| `cigarette-daily.tsx` | Cigarette price table/filter |
| `dieseldashboard.tsx` | Accordion sections (general info, PHP prices, analytics) |
| `drugprice.tsx` | Search/grouping of drug price ranges |
| `exchangeRate.tsx` | Currency conversion UI |
| `bn-prices.tsx` | Search, category filter, column visibility, change coloring |
| `construction-prices.tsx` | Search, category filter, column visibility, pagination summary |
| `indicatorClient.tsx` | Sort yearly data ascending; Recharts line chart |

BN and construction filtering is **client-side** over the rows returned by the API. The construction API supports server-side filters and pagination, but the current UI requests only the default first page and filters in memory. Treat that as a known gap, not a contract.

Shared UI helpers live in `src/components/custom/shared/` (`PageHeader`, `DataDetails`, `DateFilter`, `EmptyState`, `ErrorState`, loading skeletons).

---

## 6. Types and validation

- Shared domain types: `src/functions/types.ts`, `bn-types.ts`, `construction-types.ts`, `diesel.ts`.
- Zod schemas for economic indicators: `src/functions/zod/economic-indicator.ts`.
- The indicator context provider (`src/lib/context/indicator.tsx`) fetches `/economic-indicator/list`, validates with Zod, and exposes data/loading/error to consumers.
- Keep types in sync with [docs/api/README.md](../api/README.md). If a response field changes, update both.

---

## 7. SEO and PWA

- `generateMetadata` per category and per indicator (title, description, canonical, Open Graph).
- `sitemap.ts` lists static pages and most category routes. **Known gap:** `bn-prices` and `construction-prices` are missing.
- `robots.ts`, `manifest.ts`, icons, and splash assets support crawlers and PWA installation.
- `metadataBase`/metadata configuration lives in `src/app/layout.tsx` and `src/lib/metadata.ts`.

When adding a route, update metadata, the sitemap, navigation, and any relevant category map.

---

## 8. Known constraints

1. **Construction pagination/filtering is not wired to the API.** The UI displays page info for page 1 only.
2. **Sitemap coverage is incomplete** (BN and construction are absent).
3. **No frontend tests.** Lint, type-check, and build are the available checks.
4. **Client-side filtering loads the whole result set** for BN and the first 200 construction rows; large datasets will need server-side search/pagination.
5. **Some API clients have inconsistent cache settings** (`fetchDrugPrice` and `fetchGasoline` differ from the rest).
6. **Category metadata is duplicated in a few places** (page metadata, navigation, sitemap), so adding a category requires multiple edits.
7. **Legacy static file** `ekono-backend/src/data/data-market.ts` is no longer imported; do not treat it as the current source of category metadata.

---

## 9. Adding a category page

1. Add/confirm the backend endpoint and response type.
2. Add an API client in `src/lib/api/`.
3. Add a type in `src/functions/`.
4. Build the client component in `src/components/custom/searchparams/`.
5. Register the slug in `componentMap` and `fetcherMap` in `src/app/[category]/page.tsx`.
6. Add category metadata, navigation/sidebar entry, and sitemap entry.
7. Update [API reference](../api/README.md), [data sources](../data-sources.md), and the relevant spec.
8. Verify with `pnpm run lint`, `pnpm run build`, and manual navigation.

---

## 10. Related documents

- [System overview](README.md)
- [Backend](backend.md)
- [API reference](../api/README.md)
- [Data sources](../data-sources.md)
- [Development](../development.md)

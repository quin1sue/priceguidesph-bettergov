# frontend

Next.js App Router frontend for PriceGuides. It renders server-fetched data for SEO and performance, then hands interactive tables and charts to client components.

> Full documentation lives in [`docs/`](../docs/README.md). This README covers local setup only.

---

## Stack

- [Next.js 16](https://nextjs.org/) (App Router, React Server Components)
- React 19, TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- [shadcn/ui](https://ui.shadcn.com/) + Radix UI primitives
- [Recharts](https://recharts.org/) for charts
- [Zod](https://zod.dev/) for response validation
- Vercel hosting, analytics, and speed insights

---

## Quick start

The backend must be running first (see [`../ekono-backend/README.md`](../ekono-backend/README.md)).

```bash
cd frontend
pnpm install
cp .env.example .env      # Windows: copy .env.example .env
pnpm run dev
```

The app runs at `http://localhost:3000`.

### Environment variables

| Variable | Example | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8787` | Hono API base URL |
| `NEXT_PUBLIC_FE_DOMAIN` | `http://localhost:3000` | Public frontend origin; used by the FX proxy and canonical URLs |
| `FXRATES_API_KEY` | `...` | Server-only key for `/api/fxrates`; never expose to the browser |

---

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start the development server |
| `pnpm run lint` | Run ESLint |
| `pnpm run build` | Production build |
| `pnpm run start` | Serve the production build |
| `pnpm exec tsc --noEmit` | Type-check |

There is currently no frontend test suite.

---

## Structure

```text
frontend/
├── public/                  # Icons, banners, PWA assets
└── src/
    ├── app/                 # App Router routes, metadata, sitemap, robots, manifest
    │   ├── [category]/      # Category dashboards
    │   ├── [category]/[indicator]/  # World Bank indicator detail
    │   └── api/fxrates/     # FX proxy route handler
    ├── components/
    │   ├── custom/          # Feature components
    │   └── ui/              # shadcn/Radix primitives
    ├── functions/           # Shared types + Zod schemas
    ├── hooks/
    └── lib/
        ├── api/             # Backend fetch clients
        ├── context/         # Indicator provider
        └── report-dates.ts  # Date picker formatting
```

---

## How data loads

1. A server component in `src/app/[category]/page.tsx` reads `params` and `searchParams`.
2. It calls an API client in `src/lib/api/` with `next: { revalidate: 3600 }` (most datasets).
3. The backend returns JSON; failures render an error state.
4. The server passes `initialData` to a dynamically imported client component.
5. Client-side search, category filters, column visibility, and charts run in the browser.
6. Changing the report date updates `?year=&month=&date=`; the server refetches and the component remounts via its `key`.

Category slugs: `daily-price-index`, `cigarette-index`, `drug-price-index`, `kerosene`, `diesel`, `gasoline`, `lpg`, `currency-exchange`, `bn-prices`, `construction-prices`.

---

## Documentation

- [Frontend architecture](../docs/architecture/frontend.md)
- [System overview](../docs/architecture/README.md)
- [API reference](../docs/api/README.md)
- [Data sources](../docs/data-sources.md)
- [Development guide](../docs/development.md)
- [Operations](../docs/operations.md)
- [Agent guide](../AGENTS.md)

Do not expose `FXRATES_API_KEY` to the client. Only `NEXT_PUBLIC_*` values are shipped to the browser.

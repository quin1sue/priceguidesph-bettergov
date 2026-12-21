# Data Pipelines

> **Status:** Living document · **Last reviewed:** 2026-12-21

Every dataset enters the platform through one of four paths:

1. **Scheduled scrape** — Cloudflare Cron → fetch → parse → normalize → D1.
2. **Manual CSV import** — local script → generate idempotent SQL → Wrangler → D1.
3. **Embedded reference data** — bundled CSV/JSON → parsed/served by the Worker.
4. **Frontend proxy** — Next.js route handler → external API → cache.

This document describes each path, its schedule, failure behavior, and how to extend it.

---

## 1. Pipeline matrix

| Dataset | Source | Entry point | Target | Trigger |
| --- | --- | --- | --- | --- |
| Market prices | DA price-monitoring PDF | `insertMarketData` | `PriceGroup` → `PriceCommodity` → `PriceItem` | Cron |
| Cigarette prices | DA price-monitoring PDF | `insertCigaretteData` | `PriceGroup` → `PriceCommodity` → `PriceItem` | Cron |
| Diesel, gasoline, kerosene, LPG | GlobalPetrolPrices HTML | `insertAllFuels` | `FuelType` → `FuelSection` → `FuelItem` | Cron |
| Basic necessities | DTI NCR CSV | `import-bn.ts` | `MonthlyBnPrice` | Manual |
| Construction materials | DTI NCR CSV | `import-construction.ts` | `MonthlyConstructionPrice` | Manual |
| Prime commodities | DTI nationwide CSV | **Not implemented** | — | — |
| World Bank indicators | WDI CSV (embedded) | `decodeEconomicIndicators` | Worker memory | On demand |
| Drug prices | DOH DPRI JSON (embedded) | `/drugprice` handler | Worker memory | On demand |
| FX rates | fxratesapi.com | `/api/fxrates` route | Next.js response cache | On demand |

---

## 2. Schedules

Configured in `ekono-backend/wrangler.jsonc`; times are UTC (PHT = UTC+8).

| Cron | UTC | PHT | Job |
| --- | --- | --- | --- |
| `0 0 * * 2-6` | Tue–Sat 00:00 | Tue–Sat 08:00 | Fuel |
| `0 6-8 * * *` | Daily 06:00, 07:00, 08:00 | Daily 14:00, 15:00, 16:00 | Market |
| `30 7-9 * * *` | Daily 07:30, 08:30, 09:30 | Daily 15:30, 16:30, 17:30 | Cigarette |

Why multiple daily slots: DA may publish the latest PDF at an unknown time. Each run checks for a duplicate first, so repeated runs are safe and act as retries.

The scheduled handler wraps each job in `runJob` (try/catch/log) and uses `ctx.waitUntil` so the invocation can finish while the job continues.

---

## 3. DA market and cigarette PDFs

Files:

- `src/lib/triggers/market-index/market-triggers.ts`
- `src/lib/triggers/market-index/cigarette-triggers.ts`
- `src/services/functions/market index/pdf/parsePdfMarket.ts`
- `src/services/functions/market index/pdf/parsePdfCig.ts`

```mermaid
flowchart TD
    A[Cron fires] --> B[Fetch da.gov.ph/price-monitoring]
    B --> C[Cheerio: select latest PDF link]
    C --> D[normalizeReportDate link text]
    D -->|invalid| X[Throw; runJob logs failure]
    D -->|valid| E{Duplicate in PriceGroup?}
    E -->|yes| Y[Return already exists]
    E -->|no| F[Fetch PDF]
    F --> G[pdfjs-serverless: extract text items]
    G --> H[Group by Y, sort rows top-down, items left-right]
    H --> I[Regex: commodity headers and price lines]
    I --> J[Insert PriceGroup]
    J --> K[Insert PriceCommodity + PriceItem rows]
```

### Selectors

- Market: `#tablepress-231 .row-striping tr td a`
- Cigarette: `#tablepress-233 .row-striping tr td a`

The first matching link is treated as the latest report. If DA changes the table ID or DOM, ingestion fails and logs; use `src/scripts/url-test.ts` to debug the selector.

### PDF parsing heuristic

`pdfjs-serverless` returns text items with transform coordinates. The parser:

1. Rounds `transform[5]` (Y) and groups items into rows.
2. Sorts rows descending by Y (top to bottom).
3. Sorts items in each row ascending by `transform[4]` (left to right).
4. Joins item strings with spaces into lines.
5. Classifies lines:
   - `/^[A-Z\s]+$/` (and not a known header) → new commodity.
   - `/^(.+?)\s+([0-9]+(?:\.[0-9]{2})?|n\/a)$/i` → specification + price.
   - `n/a`, page numbers, and known header lines are skipped.
6. Cigarette parser additionally strips the first four characters of the specification and filters pack-size lines. This is a layout-specific heuristic; review it if the source format changes.

### Data mapping

| Source concept | Table | Columns |
| --- | --- | --- |
| One report | `PriceGroup` | `date` (raw link text), `category` (`market`/`cigarette`), `report_date` (ISO) |
| Commodity section | `PriceCommodity` | `group_id`, `commodity` |
| Specification + price | `PriceItem` | `commodity_id`, `specification`, `price` |

### Failure behavior

- Any fetch/parse error throws; `runJob` logs it. The previous report remains the latest served.
- No partial-report cleanup. If a failure occurs after inserting `PriceGroup`, a partial report may remain. Future work should use a batch/transaction.
- Duplicate check: `PriceGroup WHERE category = ? AND (report_date = ? OR date = ?)`.

---

## 4. Fuel prices (GlobalPetrolPrices)

Files:

- `src/lib/triggers/fuel-prices/diesel-triggers.ts`
- `src/services/functions/fuel prices/{diesel,gasoline,kerosene,lpg}-datafetch.ts`

```mermaid
flowchart TD
    A[Fuel cron] --> B[Scrape LPG]
    B --> C[Scrape Diesel]
    C --> D[Scrape Gasoline]
    D --> E[Scrape Kerosene]
    E --> F[Insert each fuel hierarchy]
```

Each scraper:

- Fetches a GlobalPetrolPrices page with a browser User-Agent.
- Uses Cheerio to read:
  - `#graphPageLeft h1` → source date text.
  - `meta[name=Description]` → description.
  - Table 0 → general info.
  - Table 1 → prices in PHP.
  - Table 2 (diesel/gasoline only) → analytics.
- Caches the result in a module variable for 15 minutes and falls back to that cache if a later scrape fails.

`insertAllFuels` inserts, in order: LPG, Diesel, Gasoline, Kerosene. Sections are:

| Fuel | Sections |
| --- | --- |
| LPG | `generalInfo`, `LPGPricesPHP` |
| Diesel | `analytics`, `generalInfo`, `dieselPricesPHP` |
| Gasoline | `analytics`, `generalInfo`, `gasolinePricesPHP` |
| Kerosene | `generalInfo`, `kerosenePricesPHP` |

Values are stored as strings (`FuelItem.value`), not numeric, because the source mixes units and descriptive values.

Failure behavior: a scraper throws if the fetch fails and no cache exists; `runJob` logs it. Fuel runs once per scheduled day, so a failure waits until the next scheduled day unless manually re-run.

---

## 5. DTI CSV imports (BN and construction)

Files:

- `src/scripts/import-bn.ts`
- `src/scripts/import-construction.ts`
- `migrations/0005_monthly_bn_price.sql`
- `migrations/0006_monthly_construction_price.sql`

### Input

- BN: `src/data/bn_datasets/YYYY_MM_NCR.csv`
- Construction: `src/data/construction_datasets/YYYY_MM_NCR.csv`

Both files have multi-row headers, not a clean single header row.

### BN detection

- Scans column 5 for the first ISO date → `report_period`.
- Reads column 6 for the previous period (ISO date or month name).
- Reads columns 10/11 for the three-months-ago period.
- Data rows are rows with non-empty product category and commodity, excluding header sentinels.

### Construction detection

- Derives `report_period` from the filename (`YYYY_MM`) or an ISO date in the first 12 rows.
- Finds the header row where column 5 is a month name matching the report month.
- Maps column 6 and column 10 month names to periods, walking backward and handling year rollover.

### Column mapping

| Concept | BN column | Construction column |
| --- | --- | --- |
| Category | 0 | 0 |
| Commodity | 1 | 1 |
| Brand | 2 | 2 |
| Specification / unit / size | 3 (spec) | 3 (unit), 4 (size) |
| SRP | 4 | — |
| Current price | 5 | 5 |
| Previous month | 6 | 6 |
| Month % change | 7 | 7 |
| Month PHP diff | 8 | 8 |
| Three months ago | 10 | 10 |
| Three-month % change | 11 | 11 |
| Three-month PHP diff | 12 | 12 |

`parseNum` strips commas and `%` and maps empty values, `NO SRP`, and `**` to `NULL`; the construction importer also maps `-` to `NULL`.

### Output

The scripts generate one `INSERT ... ON CONFLICT (...) DO UPDATE SET ...` statement per row and write:

- `migrations/YYYY_MM_bn.sql`
- `migrations/YYYY_MM_construction.sql`

These are **data-load files**, not schema migrations. Apply them explicitly:

```bash
cd ekono-backend
pnpm exec wrangler d1 execute ekono_db --local --file=migrations/2025_11_bn.sql
# use --remote only with approval
```

The conflict target is the natural key (period + category + commodity + brand + specification/unit/size with `COALESCE` for NULL-safe matching), so re-imports update rather than duplicate.

### Known issues

- SQL is generated by string interpolation with manual quote escaping. Inputs are local/trusted, but a future version should use parameterized statements or a proper loader.
- The output filename is unnumbered, so it is easy to confuse with schema migrations.
- The scripts duplicate month parsing logic.

---

## 6. Embedded reference datasets

### World Bank indicators

Files: `src/data/economic-indicators.ts`, `src/metadata/metadata-economic-indicators.ts`, `src/services/functions/economic-indicators/eco-indicator.ts`.

- PapaParse reads the CSV string with a header row.
- Year columns are detected by `/^\d{4}$/` and converted to `{ year, value }[]`.
- Metadata is joined by `INDICATOR_CODE` for name, note, and organization.
- Category is derived heuristically from the indicator name (Economic/Social/Environment/Other).
- The decoded array is cached in a module variable for the isolate lifetime.

**Known behavior:** missing yearly values become `0`, not `null`. This makes gaps look like zero on charts; the roadmap proposes preserving `null`.

### Drug prices

File: `src/data/drugprice.json`.

- Served directly by `/drugprice`.
- Grouped by the first word of `DrugName` using a reducer.
- Returns HTTP `202` with metadata and grouped data.

---

## 7. FX rates (frontend proxy)

File: `frontend/src/app/api/fxrates/route.ts`.

```mermaid
sequenceDiagram
    participant FE as Next.js page
    participant RH as /api/fxrates
    participant FX as fxratesapi.com

    FE->>RH: GET (revalidate 30s)
    alt in-memory cache < 15 min
        RH-->>FE: cached JSON
    else
        RH->>FX: latest?base=PHP&api_key=...
        FX-->>RH: JSON
        RH-->>FE: JSON + s-maxage=900, SWR=300
    end
```

- The API key is server-side only (`FXRATES_API_KEY`).
- The route caches in memory for 15 minutes and sets CDN cache headers.
- The page fetches with `revalidate: 30`.

---

## 8. Idempotency and failure matrix

| Pipeline | Duplicate protection | Re-run safety | Partial-write risk |
| --- | --- | --- | --- |
| Market | Read-then-insert check on `PriceGroup` | Usually safe; race possible | Yes, if failure after parent insert |
| Cigarette | Same | Usually safe; race possible | Yes |
| Fuel | Read-then-insert check on `FuelType` | Usually safe; race possible | Yes |
| BN | Unique natural-key index + upsert | Yes | Single statement per row |
| Construction | Unique natural-key index + upsert | Yes | Single statement per row |
| Embedded | N/A (read-only) | N/A | N/A |
| FX | Cache | N/A | N/A |

Target state: unique constraints on report groups, batch/transactional inserts, and alerting on cron failures. See [ADR 0006](../decisions/0006-idempotent-ingestion.md) and [roadmap](../roadmap.md).

---

## 9. Adding a new dataset

1. Write a spec in `docs/specs/` and get it approved.
2. Add a numbered schema migration with indexes.
3. Choose the ingestion path: cron scrape, manual import, or embedded.
4. Implement parser/loader under `src/services/functions/` and orchestration under `src/lib/triggers/` or `src/scripts/`.
5. Normalize dates to ISO and preserve the raw source value.
6. Make the load idempotent.
7. Add the API route and update [API reference](../api/README.md).
8. Add the frontend client, type, component, category map, metadata, and sitemap entry.
9. Update this document, [data-sources.md](../data-sources.md), [database.md](database.md), and the roadmap.
10. Verify locally and record evidence in the spec.

---

## 10. Related documents

- [Backend](backend.md)
- [Database](database.md)
- [Data sources](../data-sources.md)
- [Operations](../operations.md)
- [ADR 0002: scheduled ingestion](../decisions/0002-scheduled-ingestion.md)
- [ADR 0006: idempotent ingestion](../decisions/0006-idempotent-ingestion.md)

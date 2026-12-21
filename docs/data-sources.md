# Data Sources

> **Status:** Living document · **Last reviewed:** 2026-12-21

PriceGuides publishes data from Philippine government agencies and public data providers. This page records provenance, ingestion method, cadence, and caveats. It does not replace the source agencies’ own documentation or terms.

---

## 1. Source matrix

| Dataset | Publisher | Access | Cadence | Stored in |
| --- | --- | --- | --- | --- |
| Market prices | Department of Agriculture (DA) | HTML index + PDF | DA publishes periodically; cron checks three times daily | D1: `PriceGroup` / `PriceCommodity` / `PriceItem` |
| Cigarette prices | Department of Agriculture (DA) | HTML index + PDF | Cron checks three times daily | D1: `PriceGroup` / `PriceCommodity` / `PriceItem` |
| Diesel, gasoline, kerosene, LPG | GlobalPetrolPrices | HTML tables | Cron Tue–Sat | D1: `FuelType` / `FuelSection` / `FuelItem` |
| Basic necessities (BN) | Department of Trade and Industry (DTI), NCR | CSV | Monthly, manual import | D1: `MonthlyBnPrice` |
| Construction materials | DTI, NCR | CSV | Monthly, manual import | D1: `MonthlyConstructionPrice` |
| Prime commodities (PC) | DTI, nationwide | CSV | Not implemented | CSV only |
| Economic indicators | World Bank, World Development Indicators | CSV | Embedded per deploy | Worker bundle |
| Drug prices | Department of Health (DOH), Drug Price Reference Index | JSON | Embedded per deploy | Worker bundle |
| PHP exchange rates | fxratesapi.com | JSON API | Live, cached | Frontend route cache |

---

## 2. Source details

### Department of Agriculture (DA)

- Index: <https://www.da.gov.ph/price-monitoring/>
- Market PDF selector: `#tablepress-231 .row-striping tr td a`
- Cigarette PDF selector: `#tablepress-233 .row-striping tr td a`
- The first link is treated as the latest report.
- Source date text is preserved in `date`; the normalized date is stored in `report_date`.
- Coverage and methodology are defined by DA in each report. The platform does not recompute DA’s reported prices.
- Risk: table IDs, DOM structure, PDF layout, and publishing times can change. A selector change breaks ingestion until updated.

### GlobalPetrolPrices

- Diesel: <https://www.globalpetrolprices.com/Philippines/diesel_prices/>
- Gasoline: <https://www.globalpetrolprices.com/Philippines/gasoline_prices/>
- Kerosene: <https://www.globalpetrolprices.com/Philippines/kerosene_prices/>
- LPG: <https://www.globalpetrolprices.com/Philippines/lpg_prices/>
- Values are stored as text because units and labels vary by table.
- The scraper uses a browser User-Agent and a 15-minute in-memory cache.
- Verify the provider’s terms before redistributing or increasing scrape frequency.

### DTI Basic Necessities and Construction Materials

- CSV files: `ekono-backend/src/data/bn_datasets/` and `src/data/construction_datasets/`.
- File naming: `YYYY_MM_NCR.csv` (construction relies on this for period detection; BN detects an ISO date in the header).
- Source labels in the database: `DTI NCR BN Dataset`, `DTI NCR Construction Materials Dataset`.
- Coverage: National Capital Region (NCR).
- Import is manual: run `pnpm run import:bn` or `pnpm run import:construction`, then apply the generated SQL.
- The source CSV contains multi-row headers and sentinel values (`NO SRP`, `**`, `-`), which are normalized to `NULL`.

### DTI Prime Commodities (PC)

- CSV present: `ekono-backend/src/data/pc_datasets/NCR.PC_DATASET.251222.002.DNS.csv`.
- Header indicates **nationwide coverage** and “PRIME COMMODITIES (PC)”.
- **Not yet imported, stored, or exposed.** Do not cite it as a live dataset.
- Next step: create a spec, schema, importer, endpoint, and frontend category.

### World Bank — World Development Indicators

- Embedded files:
  - `src/data/economic-indicators.ts`
  - `src/metadata/metadata-economic-indicators.ts`
- The embedded WDI CSV header records “Data Source: World Development Indicators” and “Last Updated Date: 2025-10-07”.
- Indicator metadata provides name, source note, and organization.
- The platform serves values by year; it does not transform or rebase them.
- Attribution: World Bank WDI. The frontend indicator page links to the World Bank Philippines page and states CC BY 4.0; verify the current World Bank terms before redistribution.

### Department of Health — Drug Price Reference Index

- Embedded file: `src/data/drugprice.json`.
- The response date string is `Drug Price Reference Index: 2025 as of October 7, 2025`.
- Fields: `DrugName`, `Lowest`, `Median`, `Highest` (PHP).
- Grouping by the first word of `DrugName` is a presentation convenience, not a clinical classification.

### fxratesapi.com

- Endpoint used: `https://api.fxratesapi.com/latest` with `base=PHP`.
- The API key is server-side only in the Next.js route handler.
- The page displays rates relative to PHP.
- Verify the provider’s plan, attribution, and rate limits before production changes.

---

## 3. Freshness

| Layer | Effect |
| --- | --- |
| Source publication | Depends on the agency/provider |
| Cron schedule | Fuel Tue–Sat; market/cigarette three daily attempts |
| D1 write | Immediate after a successful job |
| Cloudflare edge cache | Up to 1 hour |
| Next.js data cache | Up to 1 hour for most fetches |
| FX route | 15 minutes in-memory + CDN headers; page revalidate 30 seconds |

If a report is missing, check the source first, then the cron logs, then duplicate/date normalization.

---

## 4. Raw vs normalized data

- `date` columns keep the original source text for provenance.
- `report_date` / `report_period` are normalized ISO values used for sorting and filtering.
- Numeric fields are parsed to `REAL`; sentinel strings become `NULL`.
- Unparseable dates remain `NULL` and are excluded from “latest” queries.
- Do not overwrite raw source values to make a query work; fix the parser or add a normalized field.

---

## 5. Licensing and attribution

The repository does not contain a single blanket license for the datasets. Before redistributing data:

1. Check the source agency/provider terms.
2. Preserve attribution and source links.
3. Do not imply endorsement by the agency.
4. Keep the source date and raw values available for verification.
5. Treat medical and economic data as reference information, not professional advice.

If a source’s terms conflict with publication, remove the dataset and document the change.

---

## 6. Adding a source

1. Write a spec (what data, why, coverage, cadence, legal basis).
2. Record a durable decision as an ADR if the ingestion model is new.
3. Add the parser/loader and a schema migration if needed.
4. Normalize dates and numbers; preserve raw values.
5. Make ingestion idempotent.
6. Document provenance, caveats, and attribution here.
7. Add the API/frontend surface and update the roadmap.

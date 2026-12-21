# Database

> **Status:** Living document · **Last reviewed:** 2026-12-21

Cloudflare D1 (SQLite), database name `ekono_db`, binding `MY_DB`. Schema migrations live in `ekono-backend/migrations/`.

---

## 1. Modeling approach

The schema uses two deliberate styles:

- **Normalized hierarchies** for scraped reports:
  `PriceGroup → PriceCommodity → PriceItem` and `FuelType → FuelSection → FuelItem`.
- **Wide read models** for DTI monthly imports:
  `MonthlyBnPrice` and `MonthlyConstructionPrice`, with precomputed changes and repeated period metadata.

Why: scraped reports are naturally hierarchical and written once per report; DTI data is queried by period/category/search and benefits from a single indexed table. See [ADR 0003](../decisions/0003-normalized-price-hierarchy.md) and [ADR 0005](../decisions/0005-denormalized-monthly-read-models.md).

---

## 2. ERD

```mermaid
erDiagram
    PriceGroup ||--o{ PriceCommodity : contains
    PriceCommodity ||--o{ PriceItem : has

    FuelType ||--o{ FuelSection : contains
    FuelSection ||--o{ FuelItem : has

    PriceGroup {
        TEXT id PK
        VARCHAR date
        TEXT category
        TEXT report_date
    }
    PriceCommodity {
        TEXT id PK
        TEXT group_id FK
        VARCHAR commodity
    }
    PriceItem {
        TEXT id PK
        TEXT commodity_id FK
        VARCHAR specification
        REAL price
    }
    FuelType {
        TEXT id PK
        TEXT name
        TEXT description
        TEXT date
        TEXT report_date
    }
    FuelSection {
        TEXT id PK
        TEXT fuel_id FK
        TEXT name
    }
    FuelItem {
        TEXT id PK
        TEXT section_id FK
        VARCHAR specification
        VARCHAR value
    }
    MonthlyBnPrice {
        TEXT id PK
        TEXT report_period
        TEXT previous_period
        TEXT three_months_ago_period
        TEXT product_category
        TEXT commodity
        TEXT brand_name
        TEXT specification
        REAL srp
        REAL current_price
        REAL previous_month_price
        REAL month_change_percent
        REAL month_change_php
        REAL three_months_ago_price
        REAL three_month_change_percent
        REAL three_month_change_php
        TEXT source
        TEXT source_file
    }
    MonthlyConstructionPrice {
        TEXT id PK
        TEXT report_period
        TEXT previous_period
        TEXT three_months_ago_period
        TEXT product_category
        TEXT commodity
        TEXT brand_name
        TEXT unit
        TEXT size
        REAL current_price
        REAL previous_month_price
        REAL month_change_percent
        REAL month_change_php
        REAL three_months_ago_price
        REAL three_month_change_percent
        REAL three_month_change_php
        TEXT source
        TEXT source_file
    }
```

---

## 3. Tables

### `PriceGroup`

One row per scraped DA report.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID generated with `crypto.randomUUID()` |
| `date` | VARCHAR NOT NULL | Raw source date text (provenance) |
| `category` | TEXT NOT NULL | `market` or `cigarette` |
| `report_date` | TEXT | ISO `YYYY-MM-DD`; `NULL` for unparseable legacy rows |

### `PriceCommodity`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `group_id` | TEXT NOT NULL | FK → `PriceGroup(id)` `ON DELETE CASCADE` |
| `commodity` | VARCHAR NOT NULL | Commodity name |

### `PriceItem`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `commodity_id` | TEXT NOT NULL | FK → `PriceCommodity(id)` `ON DELETE CASCADE` |
| `specification` | VARCHAR NOT NULL | Specification text |
| `price` | REAL NOT NULL | Price in PHP |

### `FuelType`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `name` | TEXT NOT NULL | `LPG`, `Diesel`, `Gasoline`, `Kerosene` |
| `description` | TEXT | Source description |
| `date` | TEXT NOT NULL | Raw source date text |
| `report_date` | TEXT | ISO `YYYY-MM-DD`; `NULL` if unparseable |

### `FuelSection`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `fuel_id` | TEXT NOT NULL | FK → `FuelType(id)` `ON DELETE CASCADE` |
| `name` | TEXT NOT NULL | `generalInfo`, `analytics`, `*PricesPHP` |

### `FuelItem`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `section_id` | TEXT NOT NULL | FK → `FuelSection(id)` `ON DELETE CASCADE` |
| `specification` | VARCHAR NOT NULL | Row label |
| `value` | VARCHAR NOT NULL | Source value as text (mixed units) |

### `MonthlyBnPrice`

One row per product per monthly period.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID |
| `report_period` | TEXT NOT NULL | ISO first-of-month date, e.g. `2025-11-01` |
| `previous_period` | TEXT | Previous month period |
| `three_months_ago_period` | TEXT | Three-month comparison period |
| `product_category` | TEXT NOT NULL | DTI product category |
| `commodity` | TEXT NOT NULL | Commodity |
| `brand_name` | TEXT | Nullable |
| `specification` | TEXT | Nullable |
| `srp` | REAL | Nullable; `NO SRP` becomes `NULL` |
| `current_price` | REAL | Nullable |
| `previous_month_price` | REAL | Nullable |
| `month_change_percent` | REAL | Precomputed by the source/importer |
| `month_change_php` | REAL | Precomputed |
| `three_months_ago_price` | REAL | Nullable |
| `three_month_change_percent` | REAL | Precomputed |
| `three_month_change_php` | REAL | Precomputed |
| `source` | TEXT | e.g. `DTI NCR BN Dataset` |
| `source_file` | TEXT | CSV filename |
| `created_at` | DATETIME | Defaults to `CURRENT_TIMESTAMP` |

### `MonthlyConstructionPrice`

Same structure as `MonthlyBnPrice` except it adds `unit` and `size` and omits `srp`.

---

## 4. Indexes

### Schema indexes

```sql
-- 0003
CREATE INDEX idx_commodity_group_id ON PriceCommodity(group_id);
CREATE INDEX idx_priceitem_commodity_id ON PriceItem(commodity_id);
CREATE INDEX idx_fuelsection_fuel_id ON FuelSection(fuel_id);
CREATE INDEX idx_fuelitem_section_id ON FuelItem(section_id);

-- 0004
CREATE INDEX idx_pricegroup_category_report_date
  ON PriceGroup(category, report_date DESC);
CREATE INDEX idx_fueltype_name_report_date
  ON FuelType(name, report_date DESC);

-- 0005
CREATE INDEX idx_monthly_bn_price_period
  ON MonthlyBnPrice(report_period DESC);
CREATE INDEX idx_monthly_bn_price_period_cat
  ON MonthlyBnPrice(report_period DESC, product_category);
CREATE UNIQUE INDEX idx_monthly_bn_price_unique
  ON MonthlyBnPrice(
    report_period,
    product_category,
    commodity,
    COALESCE(brand_name, ''),
    COALESCE(specification, '')
  );

-- 0006
CREATE INDEX idx_construction_price_period
  ON MonthlyConstructionPrice(report_period DESC);
CREATE INDEX idx_construction_price_period_cat
  ON MonthlyConstructionPrice(report_period DESC, product_category);
CREATE UNIQUE INDEX idx_construction_price_unique
  ON MonthlyConstructionPrice(
    report_period,
    product_category,
    commodity,
    COALESCE(brand_name, ''),
    COALESCE(unit, ''),
    COALESCE(size, '')
  );
```

### Why `COALESCE` in unique indexes

SQLite treats `NULL` values as distinct in a unique index. Without `COALESCE`, two rows with the same key but `NULL` brand/specification would not conflict. Coalescing to an empty string makes the natural key NULL-safe and allows `ON CONFLICT` upserts to work.

### Query coverage

| Query | Index |
| --- | --- |
| Latest market report for a category | `(category, report_date DESC)` |
| Market date list | `(category, report_date DESC)` |
| Latest fuel report by name | `(name, report_date DESC)` |
| BN period lookup | `(report_period DESC)` |
| BN category filter | `(report_period DESC, product_category)` |
| Construction period/category filter | `(report_period DESC, product_category)` |
| Child rows by parent | FK indexes from 0003 |

The construction search uses `LIKE '%term%'`, which cannot use a normal index; it is acceptable at current data sizes but will need FTS or a different strategy at scale.

---

## 5. Date semantics

| Field | Meaning | Format |
| --- | --- | --- |
| `PriceGroup.date`, `FuelType.date` | Raw source text, preserved for provenance | Source-specific |
| `PriceGroup.report_date`, `FuelType.report_date` | Normalized report date | `YYYY-MM-DD` |
| `MonthlyBnPrice.report_period` | First day of the report month | `YYYY-MM-01` |
| `MonthlyBnPrice.previous_period` | First day of the previous report month | `YYYY-MM-01` |
| `MonthlyBnPrice.three_months_ago_period` | First day of the comparison month | `YYYY-MM-01` |

ISO strings sort lexicographically in chronological order, so `ORDER BY report_date DESC` and `ORDER BY report_period DESC` are correct without date functions.

Legacy rows with `report_date IS NULL` remain in the database but are excluded from “latest” queries and date lists.

---

## 6. Migrations

### Schema migrations

| File | Purpose |
| --- | --- |
| `0003_init.sql` | Creates `PriceGroup`, `PriceCommodity`, `PriceItem`, `FuelType`, `FuelSection`, `FuelItem`, and FK indexes |
| `0004_normalize_report_dates.sql` | Adds `report_date` to `PriceGroup` and `FuelType`; deterministic backfill; new indexes |
| `0005_monthly_bn_price.sql` | Creates `MonthlyBnPrice` + indexes + unique natural key |
| `0006_monthly_construction_price.sql` | Creates `MonthlyConstructionPrice` + indexes + unique natural key |

`0001` and `0002` are not present in the repository. Treat `0003` as the baseline for the current schema.

### Generated data loads

The import scripts write `migrations/YYYY_MM_bn.sql` and `migrations/YYYY_MM_construction.sql`. These are **not** schema migrations and are not tracked by Wrangler’s migration table. Apply them explicitly:

```bash
pnpm exec wrangler d1 execute ekono_db --local --file=migrations/2025_11_bn.sql
```

### Applying migrations

```bash
cd ekono-backend
pnpm exec wrangler d1 migrations list ekono_db --local
pnpm exec wrangler d1 migrations apply ekono_db --local
# remote, with explicit approval only:
pnpm exec wrangler d1 migrations apply ekono_db --remote
```

### Adding a schema migration

1. Create the next numbered file, e.g. `0007_<description>.sql`.
2. Prefer additive changes (`ADD COLUMN`, new tables, new indexes). SQLite has limited `ALTER` support.
3. Backfill deterministically and leave ambiguous values `NULL`.
4. Add indexes for the new query paths.
5. Test locally with `migrations apply` and representative queries.
6. Update this document and the API/architecture docs.
7. For remote, export/backup first and get approval.

Never edit an applied migration. Add a new one.

---

## 7. Data integrity and known gaps

**Present**

- Primary keys on every table.
- Foreign keys with `ON DELETE CASCADE` on child tables.
- FK indexes.
- Unique natural keys on both monthly tables.
- ISO date validation at write time and API boundary.

**Gaps**

- `PriceGroup(category, report_date)` and `FuelType(name, report_date)` are not unique. Duplicate protection is a read-then-insert check, which can race under overlapping cron runs.
- Scraped parent/child inserts are not wrapped in a transaction or batch, so partial reports are possible.
- `PRAGMA foreign_keys` behavior depends on the D1 connection; migration 0003 toggles it while recreating tables. Verify cascade behavior before relying on it for destructive operations.
- No retention policy or archival table; old reports accumulate.
- No full-text index for construction search.

These are candidates for the roadmap and future ADRs.

---

## 8. Backup and inspection

```bash
# Inspect
pnpm exec wrangler d1 execute ekono_db --local --command="SELECT name FROM sqlite_master WHERE type='table';"
pnpm exec wrangler d1 execute ekono_db --local --command="SELECT category, report_date FROM PriceGroup ORDER BY report_date DESC LIMIT 5;"

# Export before risky work (verify current Wrangler syntax)
pnpm exec wrangler d1 export ekono_db --local --output=backup.sql
```

Remote exports and destructive statements require explicit approval.

---

## 9. Related documents

- [Backend](backend.md)
- [Data pipelines](data-pipelines.md)
- [ADR 0003: normalized price hierarchy](../decisions/0003-normalized-price-hierarchy.md)
- [ADR 0004: ISO report dates](../decisions/0004-iso-report-dates.md)
- [ADR 0005: denormalized monthly read models](../decisions/0005-denormalized-monthly-read-models.md)
- [ADR 0006: idempotent ingestion](../decisions/0006-idempotent-ingestion.md)

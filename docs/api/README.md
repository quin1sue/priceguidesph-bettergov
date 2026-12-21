# API Reference

> **Status:** Living contract · **Last reviewed:** 2026-12-21

Base URL: the Cloudflare Worker URL configured as `NEXT_PUBLIC_BACKEND_URL` in the frontend. Local default: `http://localhost:8787`.

All endpoints are **public, unauthenticated, and read-only**. There is no API version prefix.

---

## 1. Conventions

### Methods and CORS

- Only `GET` is allowed.
- CORS: `origin: *`, allowed headers `Content-Type`, `Authorization`.
- There is no `OPTIONS`-specific business logic beyond Hono’s CORS middleware.

### Dates

- Report dates use ISO `YYYY-MM-DD`.
- BN and construction use `report_period`, the first day of the month (`YYYY-MM-01`).
- Invalid calendar dates (for example `2025-02-31`) return `400`.
- A valid but unavailable date returns `404`.
- If `date` is omitted, the latest available report is returned.

### Caching

- Successful GET responses (`200`, `202`) are cached at the Cloudflare edge for **1 hour**.
- Most frontend server fetches also use a 1-hour Next.js data cache.
- Expect up to one hour of staleness after ingestion.

### Rate limiting

- 70 requests per 60 seconds per path per IP.
- Key: `pathname:CF-Connecting-IP` (or `anonymous`).
- Exceeded: `429` with `Retry-After: 60`.
- Cache hits may bypass the limiter because the cache middleware runs first.

### Errors

Error bodies are not fully uniform; clients should tolerate these shapes:

```json
{ "error": "Failed to fetch market data" }
```

```json
{ "message": "No market data found for this report date" }
```

```json
{ "success": false, "error": "Rate limit exceeded", "status": 429 }
```

`/economic-indicator` returns `{ "count": 0, "success": false, "results": [] }` on failure, and `/economic-indicator/list` returns a plain-text `500`. Other routes return a JSON error object. Clients should not assume a single error shape.

| Status | Meaning |
| --- | --- |
| `200` | Success |
| `202` | Accepted; used by `/drugprice` |
| `400` | Invalid query parameter (date format) |
| `404` | No data for the requested category/date |
| `429` | Rate limit exceeded |
| `500` | Unhandled query/parsing failure |

---

## 2. Economic indicators

### `GET /economic-indicator`

Filter World Bank indicators decoded from the embedded CSV.

| Query | Required | Description |
| --- | --- | --- |
| `indicator` | No | Indicator code (exact, case-insensitive) or name substring |
| `year` | No | Return only yearly points matching this year |

```http
GET /economic-indicator?indicator=SP.DYN.LE00.IN&year=2023
```

```json
{
  "count": 1,
  "success": true,
  "results": [
    {
      "slug": "SP.DYN.LE00.IN",
      "country": "Philippines",
      "countryCode": "PHL",
      "category": "Social",
      "indicatorCode": "SP.DYN.LE00.IN",
      "indicatorName": "Life expectancy at birth, total (years)",
      "note": "Source note...",
      "organization": "World Bank",
      "data": [{ "year": 2023, "value": 72.1 }]
    }
  ]
}
```

Notes:

- `count` is the number of indicator records, not yearly points.
- When `year` is provided, records without that year are still returned with an empty `data` array.
- Missing yearly values are currently decoded as `0`, not `null`.

### `GET /economic-indicator/list`

Returns metadata and data from year 2000 onward for all indicators.

```json
{
  "title": "BetterGovPh",
  "success": true,
  "result": [
    {
      "slug": "SP.DYN.LE00.IN",
      "indicatorCode": "SP.DYN.LE00.IN",
      "indicatorName": "Life expectancy at birth, total (years)",
      "description": "Source note...",
      "category": "Social",
      "organization": "World Bank",
      "data": [{ "year": 2000, "value": 69.5 }]
    }
  ]
}
```

`description` is populated from the metadata note.

---

## 3. Drug prices

### `GET /drugprice`

Returns the embedded DOH Drug Price Reference Index, grouped by the first word of each drug name.

**Status:** `202 Accepted` on success.

```json
{
  "name": "Drug Price Index",
  "description": "This dataset provides ...",
  "date": "Drug Price Reference Index: 2025 as of October 7, 2025",
  "success": true,
  "data": {
    "Acetylcysteine": [
      {
        "id": 1,
        "DrugName": "Acetylcysteine 100 mg Oral Powder Sachet",
        "Lowest": 7.7,
        "Median": 8.0,
        "Highest": 12.0
      }
    ]
  }
}
```

---

## 4. Market and cigarette prices

### `GET /market`

| Query | Required | Description |
| --- | --- | --- |
| `category` | No | `market` (default) or `cigarette` |
| `date` | No | Exact ISO report date; omit for latest |

```http
GET /market?category=market&date=2025-11-01
```

```json
{
  "success": true,
  "name": "Market Price",
  "description": "DA Price Monitoring report: market prices as of November 1, 2025",
  "date": "2025-11-01",
  "reportDate": "2025-11-01",
  "sourceDate": "November 1, 2025",
  "dateData": ["2025-11-01", "2025-10-01"],
  "commodities": [
    {
      "id": "uuid",
      "commodity": "Rice",
      "items": [
        { "specification": "Well-milled, per kg", "price": 52.0 }
      ]
    }
  ]
}
```

`name` is `"Market Price"` only when `category` is exactly `market`; otherwise the handler labels it `"Cigarette Price"`. `sourceDate` is the raw source text.

Errors:

- `400` if `date` is not a valid ISO date.
- `404` if no matching report exists.

---

## 5. Fuel prices

### `GET /fuel-prices`

| Query | Required | Description |
| --- | --- | --- |
| `category` | No | `Kerosene` (default), `Diesel`, `Gasoline`, or `LPG`; case-sensitive exact match |
| `date` | No | Exact ISO report date; omit for latest |

```http
GET /fuel-prices?category=Diesel
```

```json
{
  "success": true,
  "id": "uuid",
  "name": "Diesel",
  "description": "Source description...",
  "date": "2025-11-10",
  "reportDate": "2025-11-10",
  "sourceDate": "Philippines Diesel prices, 10-Nov-2025",
  "dateData": ["2025-11-10", "2025-11-03"],
  "sections": [
    {
      "id": "uuid",
      "name": "dieselPricesPHP",
      "items": [
        { "specification": "Diesel price, PHP/liter", "value": "58.40" }
      ]
    }
  ]
}
```

Values are strings because the source mixes units and descriptive values.

---

## 6. Basic necessities (BN)

### `GET /bn-prices/dates`

```json
{ "success": true, "dates": ["2025-11-01", "2025-10-01"] }
```

### `GET /bn-prices`

| Query | Required | Description |
| --- | --- | --- |
| `date` | No | Exact `report_period` (`YYYY-MM-01`); omit for latest |

```json
{
  "success": true,
  "name": "Basic Necessities",
  "description": "Department of Trade and Industry monitored prevailing prices ...",
  "date": "2025-11-01",
  "reportDate": "2025-11-01",
  "previousPeriod": "2025-10-01",
  "threeMonthsAgoPeriod": "2025-08-01",
  "source": "DTI NCR BN Dataset",
  "dateData": ["2025-11-01", "2025-10-01"],
  "categories": [
    {
      "category": "Bottled Water - Distilled",
      "commodities": [
        {
          "commodity": "ABSOLUTE PURE Distilled Drinking Water",
          "items": [
            {
              "id": "uuid",
              "product_category": "Bottled Water - Distilled",
              "commodity": "ABSOLUTE PURE Distilled Drinking Water",
              "brand_name": "Absolute",
              "specification": "250ml",
              "srp": null,
              "current_price": 9.5,
              "previous_month_price": 9.5,
              "month_change_percent": 0,
              "month_change_php": 0,
              "three_months_ago_price": 9.5,
              "three_month_change_percent": 0,
              "three_month_change_php": 0
            }
          ]
        }
      ]
    }
  ]
}
```

Rows are ordered by `product_category`, `commodity`, then `brand_name` before grouping.

---

## 7. Construction materials

### `GET /construction-prices/dates`

```json
{ "success": true, "dates": ["2025-11-01", "2025-10-01"] }
```

### `GET /construction-prices`

| Query | Required | Description |
| --- | --- | --- |
| `date` | No | Exact `report_period`; omit for latest |
| `category` | No | Exact `product_category` |
| `commodity` | No | Exact `commodity` |
| `brand` | No | Exact `brand_name` |
| `search` | No | `LIKE %term%` across category, commodity, brand, size |
| `page` | No | 1-based; default 1 |
| `limit` | No | Default 200; clamped to 1–500 |

```json
{
  "success": true,
  "name": "Construction Materials",
  "description": "Department of Trade and Industry monitored prevailing prices ...",
  "date": "2025-11-01",
  "reportDate": "2025-11-01",
  "previousPeriod": "2025-10-01",
  "threeMonthsAgoPeriod": "2025-08-01",
  "source": "DTI NCR Construction Materials Dataset",
  "dateData": ["2025-11-01", "2025-10-01"],
  "pagination": { "page": 1, "limit": 200, "total": 640, "pages": 4 },
  "categories": [
    {
      "category": "Ballast",
      "commodities": [
        {
          "commodity": "FIREFLY Ballast - 18W",
          "items": [
            {
              "id": "uuid",
              "product_category": "Ballast",
              "commodity": "FIREFLY Ballast - 18W",
              "brand_name": "Firefly",
              "unit": "watts",
              "size": "18 watts",
              "current_price": null,
              "previous_month_price": null,
              "month_change_percent": null,
              "month_change_php": null,
              "three_months_ago_price": null,
              "three_month_change_percent": null,
              "three_month_change_php": null
            }
          ]
        }
      ]
    }
  ]
}
```

**Important:** grouping happens after pagination, so `categories` contains only the page’s rows. The current frontend does not send `page`, `limit`, or the server-side filters.

---

## 8. Frontend FX proxy (not the Worker)

### `GET /api/fxrates` (Next.js route)

Proxies `https://api.fxratesapi.com/latest?base=PHP...` with the server-only `FXRATES_API_KEY`.

Response: the fxratesapi payload plus cache headers:

```http
Cache-Control: s-maxage=900, stale-while-revalidate=300
```

The route also keeps a 15-minute in-memory cache. The page fetches it with `revalidate: 30`.

---

## 9. Contract change checklist

When changing an endpoint:

1. Update this document (parameters, response fields, status codes, cache behavior).
2. Update frontend types/clients if the shape changes.
3. Add an ADR if the change is breaking or architectural.
4. Update the relevant spec and acceptance criteria.
5. Verify with a local request and, for data changes, representative queries.

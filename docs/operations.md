# Operations

> **Status:** Living document · **Last reviewed:** 2026-12-21

Deployment, scheduled ingestion, monitoring, and recovery procedures.

---

## 1. Deployment

### Backend (Cloudflare Workers)

```bash
cd ekono-backend
pnpm install
pnpm run deploy
```

`wrangler.jsonc` defines:

- Worker name `ekono-backend`
- D1 binding `MY_DB` → database `ekono_db`
- Cron triggers
- Rate-limit binding `FREE_RATE_LIMITER`
- Observability logs enabled (100% head sampling)

Remote schema migrations:

```bash
pnpm exec wrangler d1 migrations apply ekono_db --remote
```

Run remote migrations only with explicit approval and a backup.

### Frontend (Vercel)

- The app is deployed on Vercel from the repository.
- Set `NEXT_PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_FE_DOMAIN`, and `FXRATES_API_KEY` in the Vercel project.
- Build command: `pnpm run build`; output is handled by Next.js.
- There is no CI workflow in the repository yet; Vercel’s Git integration is the current deployment path.

### Local production checks

```bash
cd frontend
pnpm run build
pnpm run start
```

---

## 2. Cron schedules

| Cron (UTC) | PHT | Job | Function |
| --- | --- | --- | --- |
| `0 0 * * 2-6` | Tue–Sat 08:00 | Fuel | `insertAllFuels` |
| `0 6-8 * * *` | Daily 14:00–16:00 | Market | `insertMarketData` |
| `30 7-9 * * *` | Daily 15:30–17:30 | Cigarette | `insertCigaretteData` |

Each job logs `[name] success ...` or `[name] failed ...`. Failures do not retry automatically within the same invocation. Market and cigarette have three daily attempts; fuel has one.

### Testing scheduled jobs locally

Wrangler supports a scheduled-test mode:

```bash
cd ekono-backend
pnpm exec wrangler dev --test-scheduled
# then call the local scheduled endpoint, e.g.:
curl "http://localhost:8787/__scheduled?cron=0+6-8+*+*+*"
```

Confirm the exact endpoint/syntax in the current Wrangler documentation; this is a local test aid, not a production trigger.

---

## 3. Monitoring

- **Cloudflare dashboard → Workers & Pages → ekono-backend → Logs** for request and cron logs.
- **`wrangler tail`** for live logs.
- **Observability** is enabled in `wrangler.jsonc`; check the Cloudflare observability view for invocation errors and duration.
- **D1** metrics/queries in the Cloudflare dashboard.
- **Vercel** deployment and function logs for the frontend and `/api/fxrates`.

There are no alerts configured. A cron failure can be silent unless someone checks logs. Adding alerting is a roadmap item.

### What to watch

- Cron success/failure lines.
- 5xx rate on API routes.
- 429 rate (rate limiting).
- Cache hit ratio.
- D1 read/write volume.
- Data freshness: latest `report_date` / `report_period` per dataset.

---

## 4. Runbooks

### A. “The latest data is not updating”

1. Check the source page manually (DA, GlobalPetrolPrices, DTI).
2. Check cron logs for `[Market Cron] failed`, `[Cigarette Cron] failed`, or `[Fuel Cron] failed`.
3. Confirm the source date text parses with `normalizeReportDate` (invalid dates are rejected).
4. Confirm the duplicate check is not skipping a legitimate new report.
5. Confirm the edge/Next cache has expired (up to 1 hour).
6. If the scraper selector changed, update it and test with `src/scripts/url-test.ts`.

### B. Scraper selector or PDF layout changed

- DA table IDs: `#tablepress-231` (market), `#tablepress-233` (cigarette).
- Update the selector or parser, then test locally.
- Re-run the job locally or wait for the next cron window.
- Add a note to the spec/ADR if the ingestion approach changes.

### C. Partial report after a failed insert

The current ingestion is not transactional. To inspect:

```bash
pnpm exec wrangler d1 execute ekono_db --local \
  --command="SELECT id, category, date, report_date FROM PriceGroup ORDER BY report_date DESC LIMIT 5;"
```

If a report has no commodities/items, it may be partial. Cleanup is destructive:

```sql
-- Inspect first; do not run blindly
DELETE FROM PriceGroup WHERE id = '<id>';
```

`ON DELETE CASCADE` is declared, but verify foreign-key enforcement before relying on it. Prefer re-running ingestion after cleanup and document what happened.

### D. Rate-limit complaints

- Limit: 70 requests / 60 seconds / path / IP.
- Key uses `CF-Connecting-IP`; shared NAT can affect multiple users.
- Check for client loops or excessive date navigation.
- Cache hits may bypass the limiter, so origin load matters more than raw request count.

### E. Stale cache

- Edge cache TTL: 1 hour.
- Next.js data cache: 1 hour for most fetches.
- To force fresh data during development, use a different query string/date or wait for expiry.
- For production purge, use Cloudflare cache purge for the specific URL; document the action.

### F. D1 backup and restore

Before risky remote work:

```bash
cd ekono-backend
pnpm exec wrangler d1 export ekono_db --remote --output=backup-YYYYMMDD.sql
```

Verify the current Wrangler export syntax and storage location. Restore procedures should be tested on a copy, never directly on production without approval.

### G. Rollback

- **Frontend:** use Vercel’s deployment rollback to a previous successful deployment.
- **Backend:** use Cloudflare’s deployment/version rollback or redeploy the previous commit (`wrangler rollback` where supported).
- **Database:** migrations are forward-only in practice. Prefer a compensating migration; restoring a backup is a last resort and may lose newer data.

---

## 5. Backfills

1. Write/approve a spec.
2. Export or snapshot the affected table.
3. Generate or write an idempotent backfill (upsert or guarded update).
4. Test locally with representative rows.
5. Apply remotely with approval.
6. Verify counts, latest dates, and sample rows.
7. Record the action in the spec/ADR and update docs if behavior changed.

---

## 6. Remote-change policy

Require explicit human approval before:

- `wrangler d1 migrations apply ... --remote`
- `wrangler d1 execute ... --remote` with `INSERT`, `UPDATE`, `DELETE`, `DROP`, or `ALTER`
- D1 exports/imports that touch production
- changing cron schedules, cache TTLs, or rate limits
- rotating `FXRATES_API_KEY`

Agents must stop and ask rather than assume approval.

---

## 7. Incident checklist

- [ ] Identify affected dataset/endpoint and user impact.
- [ ] Check source availability and cron logs.
- [ ] Confirm whether data is stale, missing, duplicated, or malformed.
- [ ] Avoid destructive fixes until a backup exists.
- [ ] Apply the smallest reversible fix.
- [ ] Verify the API and frontend.
- [ ] Document the incident and follow-up in the roadmap/spec.

---

## 8. Related documents

- [Backend](architecture/backend.md)
- [Data pipelines](architecture/data-pipelines.md)
- [Database](architecture/database.md)
- [Security](security.md)
- [Development](development.md)

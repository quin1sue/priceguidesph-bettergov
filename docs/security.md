# Security

> **Status:** Living document · **Last reviewed:** 2026-12-21

PriceGuides is a public, read-only data platform. It stores no user accounts and no personal data. The main risks are abuse of the public API, secret leakage, SQL injection, supply-chain issues, and publishing incorrect or unauthorized data.

---

## 1. Assets and trust boundaries

| Asset | Location | Sensitivity |
| --- | --- | --- |
| Public price/economic data | D1 + Worker bundle | Public |
| `FXRATES_API_KEY` | Frontend server environment | Secret |
| Cloudflare account/bindings | Cloudflare | High |
| Vercel project/env | Vercel | High |
| Source provenance/raw dates | D1 | Integrity-critical |
| `.env`, `.wrangler/`, `.next/` | Local | Must not be committed |

Trust boundaries:

- Browser → Next.js/Vercel.
- Next.js server → Cloudflare Worker.
- Worker → external sources (DA, GlobalPetrolPrices).
- Next.js server → fxratesapi.com.
- Operators → Wrangler/D1 (privileged).

---

## 2. Secrets

- `FXRATES_API_KEY` is used only in `frontend/src/app/api/fxrates/route.ts` and must remain server-side.
- Never rename it to `NEXT_PUBLIC_*`; those values are embedded in the client bundle.
- Do not log request URLs containing API keys.
- Do not commit `.env`; use `.env.example` as the template.
- Rotate keys in the provider and deployment platform if exposure is suspected.
- Cloudflare bindings are configured in `wrangler.jsonc`; do not paste account tokens into the repo.

---

## 3. Public API protections

| Control | Implementation |
| --- | --- |
| Read-only | Only `GET` routes; CORS allows `GET` |
| CORS | `origin: *` (intentional for public data) |
| Rate limiting | 70 requests / 60 seconds / path / IP |
| Edge cache | 1 hour for successful GETs |
| Input validation | ISO date checks; pagination clamped |
| SQL safety | D1 prepared statements with `.bind()` |

### Known limitations

- Cache hits can bypass the rate limiter because the cache middleware runs first.
- IP-based limiting can affect shared NAT and does not identify users.
- There is no authentication or API key issuance.
- No WAF/bot management is configured in the repository.
- `search` uses `LIKE %term%`; `%` and `_` are treated as wildcards. This is not injection, but it can produce broad matches. There is no maximum length check.

---

## 4. SQL injection and data integrity

**Request path:** all queries use `db.prepare(...).bind(...)`. Dynamic construction filters build a `WHERE` clause from fixed fragments and push values into `binds`; values are never concatenated.

**Import scripts:** `import-bn.ts` and `import-construction.ts` generate SQL via string interpolation and manual quote escaping. Inputs are local/trusted CSV files, but this is a weaker pattern. Future work should use parameterized statements or a loader API.

**Dates:** invalid values are rejected at the API boundary (`isIsoDate`) and normalized at ingestion. Raw source dates are preserved.

**Integrity risks:**

- Market/fuel duplicate checks are read-then-insert, not constraints.
- Partial reports are possible without transactions.
- Import scripts can overwrite a generated file with the same period name.

See [ADR 0006](decisions/0006-idempotent-ingestion.md).

---

## 5. Scraping and third-party terms

- Scrapers fetch public pages with a browser User-Agent.
- Fuel scrapes are cached for 15 minutes to reduce load.
- Do not increase scrape frequency without checking the provider’s terms.
- Respect `robots.txt`, rate limits, and copyright/attribution requirements.
- The project does not bypass authentication or paywalls.
- Data licensing varies by source; see [data-sources.md](data-sources.md).

---

## 6. Supply chain

- Dependencies are locked with `pnpm-lock.yaml`; do not edit lockfiles by hand.
- Prefer `pnpm install --frozen-lockfile` in CI when CI is added.
- Review dependency updates, especially Next.js/React security advisories.
- pnpm v10 may block postinstall scripts; `frontend/package.json` lists intentionally approved build dependencies. Do not approve new ones without review.
- Pin or review GitHub Actions if CI is added.

---

## 7. Data handling and publication

- No personal data is collected by the application.
- Analytics (Vercel) may collect aggregate usage data; review the provider’s settings and privacy terms.
- Do not publish data that a source’s terms prohibit.
- Keep source dates and raw values for verification.
- Medical (drug price) and economic data are reference information, not professional advice.
- If incorrect data is published, correct it, document the cause, and add a verification step.

---

## 8. Reporting a vulnerability

Do not open a public issue with exploit details. Use the repository’s private security advisory feature (GitHub → Security → Advisories) or contact the maintainers through the [BetterGovPh community](https://bettergov.ph). Include:

- affected endpoint/file,
- reproduction steps,
- impact,
- suggested fix (if known).

There is no formal SLA.

---

## 9. Security checklist for changes

- [ ] No secrets added to code, logs, or docs.
- [ ] New SQL uses prepared statements.
- [ ] New query parameters are validated and bounded.
- [ ] New routes keep GET-only/public assumptions or document a change.
- [ ] Cache/rate-limit behavior is unchanged or documented.
- [ ] Dependencies are installed via pnpm and reviewed.
- [ ] Data source terms and attribution are respected.
- [ ] Remote/destructive commands require approval.

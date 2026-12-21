# ADR 0007: Edge caching and per-IP rate limiting at the Worker

- **Status:** Accepted
- **Date:** 2026-12-21 (retrospective)
- **Deciders:** PriceGuides maintainers
- **Related:** [Backend](../architecture/backend.md), [Security](../security.md), [API reference](../api/README.md)

## Context

The API is public, read-only, and mostly serves the same report to many users. Scraping is expensive, but reads are cheap and highly cacheable. The platform needs protection from accidental or abusive request spikes without adding authentication.

## Decision

- Cache successful GET responses with the Cloudflare Cache API:
  - cache name `priceguides-cache-v2`
  - `Cache-Control: max-age=3600`
  - cacheable statuses `200` and `202`
- Enable CORS for `*` with GET only.
- Apply a Workers Rate Limiting binding (`FREE_RATE_LIMITER`):
  - limit: 70 requests per 60 seconds
  - key: `${pathname}:${CF-Connecting-IP ?? "anonymous"}`
  - response: `429` with `Retry-After: 60`
- Add a second cache layer in Next.js (`revalidate: 3600` for most fetches).

Middleware order is cache → CORS → rate limiter. Cache hits return before the limiter runs.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| No cache; query D1 on every request | Higher latency and D1 read usage for identical responses. |
| KV or Redis cache | Another service/binding; Cache API is built in and sufficient for URL-keyed responses. |
| Rate limit only at the CDN/WAF | The Worker binding is simple and co-located with the API; WAF can be added later. |
| Authenticated API keys | The data is public; keys add friction without protecting sensitive data. |
| Per-user limits | No user identity; IP-based limiting is the available signal. |

## Consequences

### Positive

- Most requests are served from edge cache with low latency.
- D1 and scraping infrastructure are shielded from repeated reads.
- Basic abuse protection with no auth or extra service.
- Next.js adds another layer of caching for server-rendered pages.

### Negative / trade-offs

- Data can be stale for up to one hour after ingestion.
- Cache hits bypass the rate limiter, so the limit applies to origin work rather than every request.
- IP-based limits can affect users behind shared NAT/proxies.
- The limiter is per pathname, so a client can use 70 requests per endpoint per minute.
- Cache invalidation is TTL-based; there is no purge hook after ingestion.

### Follow-ups

- Consider a cache purge/tagging strategy after successful ingestion.
- Add monitoring for 429 rates and cache hit ratio.
- Revisit the middleware order if per-IP limiting of cached responses becomes a requirement.

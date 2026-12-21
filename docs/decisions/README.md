# Architecture Decision Records (ADRs)

> **Status:** Living index · **Last reviewed:** 2026-12-21

An Architecture Decision Record captures a durable technical decision, the context that forced it, and its consequences. ADRs explain **why** the system is shaped the way it is.

---

## Index

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-platform-stack.md) | Next.js frontend, Hono on Cloudflare Workers, D1 database | Accepted |
| [0002](0002-scheduled-ingestion.md) | Ingest via scheduled cron jobs instead of request-time scraping | Accepted |
| [0003](0003-normalized-price-hierarchy.md) | Normalized parent/child tables for scraped reports | Accepted |
| [0004](0004-iso-report-dates.md) | Add ISO `report_date` while preserving raw source dates | Accepted |
| [0005](0005-denormalized-monthly-read-models.md) | Wide, denormalized monthly tables for DTI datasets | Accepted |
| [0006](0006-idempotent-ingestion.md) | Make every ingestion path safe to re-run | Accepted (partially implemented) |
| [0007](0007-edge-caching-and-rate-limiting.md) | Edge cache + per-IP rate limiting at the Worker | Accepted |
| [0008](0008-embedded-reference-datasets.md) | Bundle World Bank and DOH data with the Worker | Accepted |
| [0009](0009-documentation-and-sdd.md) | Docs-as-code, ADRs, and Spec-Driven Development | Accepted |

Most records are **retrospective**: they document decisions made during the initial build (October 2025 – September 2026) and were written down on 2026-12-21.

---

## When to write an ADR

Write one when a decision is:

- hard or expensive to reverse (database shape, hosting, public API contract),
- cross-cutting (caching, rate limiting, ingestion strategy, auth),
- likely to be questioned later (“why is this denormalized?”),
- a change from a previously recorded decision.

You do **not** need an ADR for routine implementation choices (variable names, component structure, minor refactors).

---

## Lifecycle

| Status | Meaning |
| --- | --- |
| `Proposed` | Under discussion; not yet binding |
| `Accepted` | Current decision; code should follow it |
| `Superseded` | Replaced by a newer ADR; link the replacement |
| `Deprecated` | No longer recommended, but not yet replaced |
| `Rejected` | Considered and declined; kept for context |

ADRs are immutable once accepted. To change a decision:

1. Write a new ADR that references the old one.
2. Mark the old ADR `Superseded by NNNN`.
3. Update the index and any architecture docs that describe the old behavior.

Do not rewrite the history of an accepted ADR.

---

## Naming and format

- File: `NNNN-kebab-case-title.md` (four-digit sequence).
- Use [template.md](template.md).
- Required sections: Status, Date, Context, Decision, Alternatives, Consequences.
- Link related specs, docs, and code paths.
- Keep it concise; an ADR is a record, not a design document.

---

## Relationship to other documents

| Document | Answers |
| --- | --- |
| Spec (`docs/specs/`) | What are we building, for whom, and how will we know it works? |
| ADR (`docs/decisions/`) | Which durable decision did we make, and why? |
| Architecture (`docs/architecture/`) | How does the system work today? |
| Roadmap (`docs/roadmap.md`) | What comes next, in what order? |

A spec may require an ADR. An ADR may supersede another ADR. Architecture docs should reflect the accepted ADRs.

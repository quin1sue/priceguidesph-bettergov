# PriceGuides Documentation

> **Status:** Living index · **Last reviewed:** 2026-12-22

This folder is the source of truth for how PriceGuides is designed, operated, and changed. Documentation is versioned with the code and is part of the definition of done.

---

## Start here

| If you want to… | Read |
| --- | --- |
| Understand the whole system | [Architecture overview](architecture/README.md) |
| Work on the API or cron jobs | [Backend](architecture/backend.md) |
| Work on the Next.js app | [Frontend](architecture/frontend.md) |
| Understand scraping and imports | [Data pipelines](architecture/data-pipelines.md) |
| Change the database | [Database](architecture/database.md) |
| Call or extend the API | [API reference](api/README.md) |
| Know where data comes from | [Data sources](data-sources.md) |
| Set up the project locally | [Development](development.md) |
| Deploy, monitor, or fix data | [Operations](operations.md) |
| Review security posture | [Security](security.md) |
| Understand a term | [Glossary](glossary.md) |
| See what is planned | [Roadmap](roadmap.md) |
| Track the active optimization slices | [Milestone 1 — Performance and data access](milestones/0001-performance-and-data-access.md) |
| Use an AI coding agent | [AGENTS.md](../AGENTS.md) |

---

## Documentation map

```text
docs/
├── README.md                     # This index
├── architecture/
│   ├── README.md                 # System context, topology, request lifecycle
│   ├── backend.md                # Hono routes, middleware, cron, D1 access
│   ├── frontend.md               # App Router, data fetching, caching, UI state
│   ├── data-pipelines.md         # End-to-end ingestion for every dataset
│   └── database.md               # ERD, tables, indexes, migrations
├── api/
│   └── README.md                 # HTTP contract and examples
├── decisions/
│   ├── README.md                 # ADR process and index
│   ├── template.md               # ADR template
│   └── 0001-… 0009-…             # Accepted decisions
├── specs/
│   ├── README.md                 # SDD lifecycle and agent contract
│   └── template.md               # Feature spec template
├── milestones/
│   └── 0001-performance-and-data-access.md  # Active milestone and slices
├── data-sources.md               # Provenance, cadence, licensing caveats
├── development.md                # Setup, commands, common tasks
├── operations.md                 # Deploy, cron, runbooks, backfills
├── security.md                   # Secrets, CORS, rate limits, SQL safety
├── glossary.md                   # Domain and technical terms
└── roadmap.md                    # Sequenced gaps and candidate work
```

---

## Spec-Driven Development (SDD)

This project uses a lightweight SDD loop:

```mermaid
flowchart LR
    A[Problem / idea] --> B[Spec in docs/specs]
    B --> C{Approved?}
    C -- No --> A
    C -- Yes --> D[ADR if decision is durable]
    D --> E[Implement + verify]
    E --> F[Update docs + spec status]
    F --> G[Verified]
```

1. **Spec** — define the problem, requirements, and acceptance criteria in [`specs/`](specs/README.md).
2. **Decide** — record hard-to-reverse choices in [`decisions/`](decisions/README.md).
3. **Implement** — keep changes small and within the approved scope.
4. **Verify** — run the commands in [development.md](development.md), record evidence.
5. **Document** — update architecture, API, data, and operations docs in the same change.

The spec says **what and why**. The ADR says **which durable decision was made and why**. The architecture docs say **how the system works today**. The roadmap says **what comes next**.

---

## Document conventions

- Every living document starts with a **Status** and **Last reviewed** line.
- ADRs are immutable once accepted; supersede rather than rewrite.
- Specs use a status lifecycle: `Draft → Approved → In progress → Verified` (or `Superseded` / `Rejected`).
- Use relative links so documents work on GitHub and in editors.
- Prefer Mermaid diagrams for flows and ERDs; keep them small enough to read.
- Record uncertainty as an **Open question**; never invent a source, schedule, or contract.
- When code and docs disagree, treat it as a bug. Fix the docs or the code, and note the change.

## Ownership

Maintainers own the accuracy of these documents. Any contributor changing behavior is expected to update the relevant document in the same pull request.

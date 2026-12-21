# ADR 0009: Docs-as-code, ADRs, and Spec-Driven Development

- **Status:** Accepted
- **Date:** 2026-12-21
- **Deciders:** PriceGuides maintainers
- **Related:** [Documentation index](../README.md), [AGENTS.md](../../AGENTS.md), [Specs](../specs/README.md)

## Context

The project was built quickly and then paused. Architecture, data provenance, and operational knowledge live mostly in code and commit history. The maintainer is returning after a long gap and wants to use AI coding agents safely and effectively.

Agentic development amplifies both good and bad context: an agent with accurate docs can make consistent changes; an agent without them will guess, duplicate patterns, or break contracts. The project needs a durable, reviewable source of truth that lives with the code.

## Decision

Adopt docs-as-code with three complementary layers:

1. **Architecture and operations docs** in `docs/` describe how the system works today.
2. **ADRs** in `docs/decisions/` record durable decisions and their trade-offs.
3. **Specs** in `docs/specs/` define each non-trivial change before implementation, following a lightweight Spec-Driven Development loop.

Also:

- Add a root `README.md` and a canonical `AGENTS.md` for agent instructions.
- Make documentation updates part of the definition of done.
- Keep docs versioned and reviewed in the same pull request as the code.
- Use relative links and Mermaid diagrams so docs render on GitHub and in editors.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Wiki or external docs | Drifts from code, harder to review with changes, poor agent context. |
| Code comments only | Good for local detail, poor for system context, decisions, and operations. |
| One giant README | Becomes unwieldy and mixes audience/concerns. |
| No formal specs; issue descriptions only | Loses acceptance criteria and decision context; agents improvise. |
| Heavy process/templates | Too much overhead for a small maintainer team; the chosen loop is intentionally lightweight. |

## Consequences

### Positive

- New contributors and agents can load context in a predictable order.
- Decisions are explainable (“why is this denormalized?”).
- Specs provide scope and acceptance criteria before code is written.
- Documentation changes are reviewed with the code, reducing drift.

### Negative / trade-offs

- Documentation maintenance is ongoing work.
- Specs can become stale if statuses are not updated.
- More files to navigate; the index and AGENTS.md mitigate this.
- Retrospective ADRs cannot capture every nuance of past decisions.

### Follow-ups

- Keep `docs/README.md` and `AGENTS.md` current as the entry points.
- Add a spec for the next substantial feature (Prime Commodities is a candidate).
- Review docs during each release and update “Last reviewed” dates.
- Add link checking to CI when CI is introduced.

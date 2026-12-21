# Specs (Spec-Driven Development)

> **Status:** Living process · **Last reviewed:** 2026-12-22

A spec defines **what** a change must accomplish and **how we will know it works**, before code is written. Specs give humans and AI agents the same scope, constraints, and acceptance criteria.

This project uses a lightweight SDD loop; it is intentionally smaller than a full formal process.

---

## 1. When a spec is required

Required for non-trivial changes:

- new dataset or data source,
- new or changed public API contract,
- schema or migration changes,
- ingestion/caching/rate-limit changes,
- multi-state UI features,
- security-relevant changes,
- refactors that touch multiple layers.

Not required for:

- typos, broken links, formatting,
- one-line bug fixes with obvious behavior,
- dependency updates with no code impact.

If unsure, write a short spec. It is cheaper than guessing.

---

## 2. Lifecycle

| Status | Meaning |
| --- | --- |
| `Draft` | Being written; not approved for implementation |
| `Approved` | Scope and acceptance criteria agreed; implementation may start |
| `In progress` | Implementation underway; tasks/decisions updated |
| `Verified` | Acceptance criteria met; verification evidence recorded |
| `Superseded` | Replaced by another spec; link it |
| `Rejected` | Considered and declined; kept for context |

A spec may be small. One page is fine if it captures the problem, scope, design, and acceptance criteria.

---

## 3. Naming and location

- File: `docs/specs/NNNN-kebab-case-title.md` (four-digit sequence).
- Start from [template.md](template.md).
- Link related ADRs, architecture docs, and issues.
- Keep the status and “Last updated” fields current.

The first feature spec is [0001-read-path-query-consolidation.md](0001-read-path-query-consolidation.md) (Verified); remaining candidate work is listed in [roadmap.md](../roadmap.md) and the active optimization slices in [Milestone 1](../milestones/0001-performance-and-data-access.md).

---

## 4. Required content

Every spec should answer:

1. **Problem** — what is wrong or missing, and for whom?
2. **Goals / non-goals** — scope boundaries.
3. **Requirements** — functional and non-functional.
4. **Design** — data, API, UI, and operational impact.
5. **Acceptance criteria** — testable statements.
6. **Verification plan** — commands, fixtures, manual checks.
7. **Rollout/rollback** — migrations, flags, data backfills, reversibility.
8. **Tasks** — small, ordered steps.
9. **Open questions** — unresolved items; do not hide uncertainty.

If the design requires a durable decision, add an ADR and link it.

---

## 5. Agent contract

AI agents working in this repository must:

- Read `AGENTS.md`, the relevant architecture docs, and the approved spec before changing code.
- Not implement a non-trivial change without an `Approved` spec.
- Keep changes within the spec’s scope; surface scope creep instead of silently expanding.
- Update the spec’s task list, verification evidence, and status as work progresses.
- Add an ADR when a durable decision is made or changed.
- Stop and ask before remote/destructive database operations.
- Update the API/architecture/data/operations docs in the same change.

If the code and spec disagree, stop and report the conflict.

---

## 6. Review checklist

- [ ] Problem and users are clear.
- [ ] Goals and non-goals are explicit.
- [ ] Requirements are testable.
- [ ] Data/API/UI impacts are described.
- [ ] Acceptance criteria cover success and failure paths.
- [ ] Verification commands are listed.
- [ ] Rollout/rollback and data migration risks are addressed.
- [ ] Related ADRs/docs are linked.
- [ ] Status and last-updated date are correct.

---

## 7. Example flow

```text
1. Problem: PC dataset CSV exists but is not exposed.
2. Spec: docs/specs/0001-prime-commodities.md (Draft -> Approved).
3. ADR: reuse the monthly read-model pattern (or supersede it).
4. Implement: migration, importer, endpoint, frontend, docs.
5. Verify: local import, API sample, UI navigation, type-check/build.
6. Update spec: tasks done, evidence recorded, status Verified.
7. Update roadmap and architecture docs.
```

---

## 8. Relationship to other documents

| Document | Answers |
| --- | --- |
| Spec | What are we building, for whom, and how will we verify it? |
| ADR | Which durable decision did we make, and why? |
| Architecture | How does the system work today? |
| Roadmap | What comes next, in what order? |
| AGENTS.md | How should an agent operate in this repository? |

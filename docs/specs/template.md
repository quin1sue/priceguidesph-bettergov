# NNNN: Feature title

| Field | Value |
| --- | --- |
| **Status** | Draft / Approved / In progress / Verified / Superseded / Rejected |
| **Owner** | Name or role |
| **Created** | YYYY-MM-DD |
| **Last updated** | YYYY-MM-DD |
| **Related ADRs** | `docs/decisions/NNNN-...` |
| **Related docs** | Architecture/API/data links |
| **Related issues** | Links |

## 1. Summary

One paragraph: what changes and why.

## 2. Problem

Describe the current behavior, who is affected, and the cost of leaving it unchanged. Include evidence (data, logs, user feedback) where possible.

## 3. Goals

- …

## 4. Non-goals

- …

## 5. Users and use cases

| User/actor | Use case |
| --- | --- |
| … | … |

## 6. Requirements

### Functional

- [ ] …
- [ ] …

### Non-functional

- Performance:
- Reliability:
- Security:
- Accessibility:
- Observability:

## 7. Design

### Data

Tables, migrations, indexes, retention, backfill. Link the ERD/database doc.

### API

Endpoints, parameters, response fields, status codes, caching, rate limits. Link the API reference.

### UI

Routes/components, server vs client boundaries, loading/error/empty states, URL state.

### Operations

Cron/import changes, deployment steps, monitoring, rollback.

## 8. Acceptance criteria

- [ ] Given …, when …, then …
- [ ] Error case: …
- [ ] Data integrity: …
- [ ] Documentation updated.

## 9. Verification plan

```bash
# commands to run
```

Manual checks:

- …

Fixtures/sample data:

- …

## 10. Rollout and rollback

- Migration/backfill steps:
- Feature flag (if any):
- Rollback plan:
- Data backup requirement:

## 11. Tasks

- [ ] Write/approve spec
- [ ] Add ADR (if needed)
- [ ] Migration
- [ ] Backend implementation
- [ ] Frontend implementation
- [ ] Tests/verification
- [ ] Docs/API/roadmap updates
- [ ] Status → Verified

## 12. Open questions

| Question | Owner | Resolution |
| --- | --- | --- |
| … | … | … |

## 13. Verification evidence

Record commands, dates, and results when the spec is verified. Do not claim checks that were not run.

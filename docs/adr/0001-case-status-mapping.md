# ADR 0001: Case workflow stages and the derived pipeline status

Status: accepted, 2026-12-16. Applies to branch `backend/postgres`.

## Context
The brief asks for a case `status` pipeline of SCANNED, DESIGNED, PRINTING or MILLING, READY, SEATED. The prototype already had a finer workflow of 11 stages, with legal transitions, roles and a failed-print loop (`src/domain/caseMachine.ts`). Collapsing the workflow to five values would lose the wash, cure, QC and billing steps the demo depends on.

## Decision
Keep both, and make one a function of the other.

- `Case.state` (text) holds the workflow stage. It is the source of truth and the only thing the state machine reads or writes.
- `Case.status` (enum `CaseStatus`, nullable) holds the coarse pipeline value. It is computed by `pipelineStatus()` in `src/domain/pipeline.ts` and written in the same update as `state` (`advanceCase`, the seed). Nothing sets it directly.

| Workflow stage (`state`) | Pipeline status (`status`) |
|---|---|
| planned | none (null) |
| scan_received | SCANNED |
| design_ready, design_approved, queued | DESIGNED |
| printing, washing, curing | PRINTING |
| qc | READY |
| delivered, billed | SEATED |

"Old statuses" here means the 11 workflow stages the prototype used before the enum existed. They were not renamed or removed. A new case starts at `planned` with no status because no scan has arrived.

MILLING is in the enum so the schema matches the brief, and is never produced. The product scope is printed appliances and the workflow has no milling path: there is no milling machine, no milling job or event type, and no hand-off role for one. Producing MILLING would need a second branch in the state machine (for example `design_approved` to `milling` to `qc`) and a way to choose it per case, which is out of scope.

## Consequences
- The enum can be filtered on in SQL without parsing stages.
- Nothing in the database forces `status` to agree with `state`. The agreement is kept by writing both in one place, and a test checks every seeded and advanced case (`src/domain/pipeline.test.ts`, `src/server/seed.test.ts`).
- Adding a stage means adding it to `pipelineStatus()`; the compiler fails the build on an unmapped stage because the function switches exhaustively over `CaseState`.
- Adding milling later is additive: a new stage and event, one more `case` in `pipelineStatus()`, no migration of existing rows.

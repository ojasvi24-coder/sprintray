# ADR 0003: AI proposes, a person approves, the audit log names both

**Decision.** AI output never changes a record by itself. The copilot's write tools create a proposal (`AiAction`, feature `copilot.proposal`). Approving it runs the normal server function under the approver's permissions. The audit row has the agent (`agent:copilot`, role AGENT) as actor and the approver in the detail. Note drafts are text in a form; only the clinician's signature saves a note.

**Why.** It keeps a human accountable for every change and keeps the agent from holding more rights than the person using it.

**Consequences.** One extra click for staff. A failed approval restores the proposal so it can be retried. Eval tests cover permission denial, approval, and the audit shape.

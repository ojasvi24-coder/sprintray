# ADR 0004: feature modules, migrated gradually

**Decision.** New features live in `src/modules/<name>` with their server code, UI and tests together. Older code stays in `src/server` and `src/components` until it is touched for another reason.

**Why.** A bulk move of the scheduling, patient, case and billing code would touch most imports in the repo and could not be verified end to end in this phase. Mixing is honest and low risk.

**Consequence.** The layout is not yet uniform. `docs/architecture.md` lists which module is where.

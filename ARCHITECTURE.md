# ARCHITECTURE.md

## Diagram
```
 Browser (Next.js app router, React)
   | server actions + route handlers (REST /api/v1)   | SSE /api/v1/events
   v                                                   v
 Domain layer (pure TypeScript, unit tested)
   case state machine | batching optimizer | schedule-sync | claim builder | cost/margin
   |            |             |                |
 Adapters (interfaces, each with a labeled simulator)
   PrinterAdapter  ScanSourceAdapter  ClaimsAdapter(837D)  AiAdapter(Anthropic | mock)
   |
 Data: Prisma ORM -> Postgres           Event bus (in-process) -> SSE     Audit log table
```

## Stack and tradeoffs
| Choice | Why | Tradeoff |
|---|---|---|
| Next.js + TypeScript | One repo for UI and API; Vercel deploy; fast to build | Server actions on serverless make long-lived state awkward (see Live updates) |
| Prisma + Postgres | Typed client, SQL migrations, exclusion constraints for bookings, one-command local DB in Docker | Needs Docker locally |
| Tailwind + own tokens | Tokens in one file; no default component library look | More hand-built components |
| three.js | Mesh viewer (GLB) | Bundle size; lazy loaded on the case page only |
| react-advanced-odontogram (MIT) | Working, tested chart (RECON.md) | Dependency on a young project; wrapped behind our own `Odontogram` component so it can be swapped |
| cosyte/x12 (MIT, pinned) | 837D generation/validation | Young repo; wrapped behind `ClaimsAdapter` |
| Anthropic API with mock fallback | AI features; demo never breaks without key or network | Mock output is canned; labeled everywhere |

## Data model (core tables)
patient, insurance_policy, medical_history, provider, operatory, appointment, tooth_condition, treatment_plan, treatment_item(procedure_code, tooth, fee, estimate), **case**(treatment_item_id, indication, kit, state, due_at), case_event(state transitions, actor, ts, failure reason), print_job(kit, material, case ids, est_start, est_ready), resin_lot, resin_tank(rfid, remaining_ml), material_use(job, lot, ml), claim, claim_line, ledger_entry, imaging_asset(attribution, kind), ai_action(feature, input hash, output, confidence, approved_by), audit_log(actor, role, action, entity, ts), user(role).

## Workflow engine
- **Case state machine** (pure function `transition(case, event)`): `planned -> scan_received -> design_ready -> design_approved -> queued -> printing -> washing -> curing -> qc -> delivered -> billed`, plus `failed(print)` and `reprint` loops back to `queued`. Illegal transitions throw; each transition writes a `case_event`.
- **Batching optimizer**: groups queued cases into jobs by material and kit rules (Standard 6+ models, Arch small batches, Duo two materials). Same-day cases are prioritized. Inputs and outputs are plain data so it is unit testable. Time estimates are heuristic assumptions, not SprintRay figures (documented in DECISIONS.md).
- **Schedule sync**: delivery slot = job `est_ready` + wash + cure + QC buffer. A conflict raises a live warning on the appointment.
- **Traceability**: each job deducts resin from a tank and records lot to the patient.

## Live updates
In-process event bus feeds SSE. On a single Node process this is exact. On Vercel serverless, instances do not share memory, so the deployed demo uses short-interval polling of a `/events?since=` endpoint backed by the DB event table (same API to the client), documented as the reason a real deployment needs Redis/Postgres LISTEN-NOTIFY. Decision in DECISIONS.md.

## AI integration
`AiAdapter` with typed outputs (zod). Every call: structured prompt, JSON output, confidence, cited inputs (chart fields used), written to `ai_action`. Clinical writes need explicit human approval. Evals: `evals/*.json` cases with expected outputs, run by `npm run eval` against mock and, when a key exists, the real model; results go in the README.

## API and adapters
Versioned REST under `/api/v1` with OpenAPI generated from zod, so a SprintRay Cloud service could create cases and push printer events. Adapters: `PrinterAdapter` (queue, status events), `ScanSourceAdapter`, `ClaimsAdapter`, `AiAdapter`. A real PrintOS or Cloud Drive integration would need: partner API access and auth, a webhook or event feed for job state, a file transfer contract for scans and meshes, and an indication-to-material mapping. None of this is public (RECON.md), so only simulators exist.

## Security and HIPAA posture (demo vs real)
Demo: synthetic patients and generated 3D meshes (the only real-person material is the sample radiographs and photos from public datasets, see /credits), role-based access enforced server side on every route, audit log on every patient read and write, zod validation, no secrets in repo, notice banner. A real deployment would need: HIPAA-compliant hosting and BAAs (cloud host, DB, Anthropic), encryption at rest and in transit, MFA/SSO, per-tenant isolation, retention and breach procedures, and access reviews. Not claiming compliance.

## Scaling to many practices
`practice_id` on every row (present in the schema from day one, single seeded value in the demo), row-level scoping in the data layer, Postgres, a queue for printer events, object storage for scans and meshes, per-practice fee schedules.

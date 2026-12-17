# SprintRay Practice (concept prototype)

> Concept prototype built for the SprintRay engineering challenge. Not an official SprintRay product. Demo data, not for clinical use.

**Thesis:** the PMS where the chart, the schedule and the printer are one system. Hero flow: a same-day crown from chart to claim without retyping.

Docs: [SCOPE](SCOPE.md) · [VISION](VISION.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DECISIONS](DECISIONS.md) · [DESIGN](DESIGN.md) · [RECON](RECON.md) · [DATASETS](DATASETS.md) · [AI_LOG](AI_LOG.md) · [PLAN](docs/PLAN.md) · [CHANGES](docs/CHANGES.md) · [DEMO](docs/DEMO.md) · [COMPLIANCE](docs/COMPLIANCE.md)

## Setup
Needs Node 24 (20.19 or newer should work) and Docker.

```bash
npm run setup   # creates .env, installs, starts Postgres on port 5433, migrates, seeds
npm run dev     # http://localhost:3000
```

If port 3000 is taken: `npm run dev -- -p 3100`. Setup only seeds an empty database. `npm run db:reset` wipes and reseeds it, which also moves "today's" 26 appointments to the current date; run it if the schedule looks empty on a later day.

| Script | Does |
|---|---|
| `npm test` | Vitest against a separate `practice_test` database |
| `npm run test:e2e` | Playwright against a production build on port 3210. Uses installed Google Chrome, or set `E2E_CHANNEL=chromium` after `npx playwright install chromium` |
| `npm run lint`, `npm run typecheck`, `npm run build` | Checks |
| `npm run db:migrate`, `npm run db:seed`, `npm run db:reset` | Database |
| `npm run data:fetch` | Re-fetch the public datasets and rebuild the shipped samples |

Settings are in `.env` (see `.env.example`): `DATABASE_URL`, `AUTH_SECRET`, `IDLE_MINUTES`, `DEMO_MODE`, `CRON_SECRET` (turns on `POST /api/v1/cron/eligibility`). The defaults are local demo values. Change the database password and `AUTH_SECRET` before putting this anywhere shared.

## Demo credentials
Fictional staff. Password for all: `Demo-Practice-2026!`. The login page and the "Sign in as" menu do this in one click while `DEMO_MODE` is on.

| Role | Email | Name |
|---|---|---|
| Dentist | dentist@demo.test | Dr. Priya Raman |
| Hygienist | hygienist@demo.test | Alex Rivera, RDH |
| Front desk | frontdesk@demo.test | Sam Okafor |
| Lab tech | lab@demo.test | Dana Whitfield |
| Admin | admin@demo.test | Jordan Lee |

`DEMO_MODE="false"` hides the shortcuts, but the seeded accounts still use the public password above. Do not expose a seeded database.

## Architecture
```mermaid
flowchart LR
  B[Browser] --> P[proxy.ts: session and section 403]
  P --> R[Pages, server actions, route handlers]
  R --> S["src/server: permission check, Zod, audit"]
  S --> D[(Postgres via Prisma)]
  S --> X[Demo adapters: eligibility, clearinghouse, appeal drafts]
  A[Auth.js credentials, bcrypt] --> D
  P -.-> A
  M[src/lib/permissions.ts] -.-> P
  M -.-> S
```
Times are stored in UTC and shown in the practice time zone (`America/Los_Angeles`). Overlapping bookings for an operatory or provider are refused twice: by the server with a readable message, and by a Postgres exclusion constraint.

## Permission matrix
Source of truth: [`src/lib/permissions.ts`](src/lib/permissions.ts), checked on the server.

| Can | Dentist | Hygienist | Front desk | Lab tech | Admin |
|---|---|---|---|---|---|
| Open patient records | yes | yes | yes | no | yes |
| Edit demographics (no screen yet) | no | no | yes | no | yes |
| See medical history | yes | yes | no | no | yes |
| See insurance | yes | yes | yes | no | yes |
| Read clinical notes | yes | yes | no | no | yes |
| Edit clinical data | yes | yes | no | no | yes |
| See and move the schedule | yes | yes | yes | no | yes |
| See cases | yes | yes | yes | yes | yes |
| Advance cases (scan, delivery) | yes | no | no | yes | yes |
| Run the print queue | no | no | no | yes | yes |
| Approve designs and AI output | yes | no | no | no | yes |
| Verify eligibility | yes | no | yes | no | yes |
| See claims | yes | no | yes | no | yes |
| Send claims | no | no | yes | no | yes |
| Read the audit log | no | no | no | no | yes |

Lab tech sees patient names on cases, and nothing else about the patient.

## Known limitations
- **Not HIPAA compliant, not SOC 2 audited, not for clinical use.** Synthetic data only. See [COMPLIANCE](docs/COMPLIANCE.md).
- Demo passwords are public; there is no MFA, SSO, lockout or rate limiting.
- The audit log rejects UPDATE and DELETE, but a database owner can still truncate it or drop the trigger.
- Server actions report a refusal as a result with `status: 403`; route handlers and blocked pages return a real HTTP 403.
- The case pipeline status (`SCANNED` to `SEATED`) is derived from a more detailed workflow stage. `MILLING` is never used.
- One practice, one time zone. The schedule window is 10 days back to 20 days ahead, 8 AM to 6 PM.
- Eligibility, the claims clearinghouse, appeal drafts and attachments are mocked. Printer and scanner events are simulated.

## What is real, simulated, and left out
Status as of 2026-12-16. Honest list, updated each phase.

**Demo mode (mocked, no live integration):** insurance eligibility, the claims clearinghouse, the appeal letter drafter (a template, not a model), sample claim attachments.

| | State |
|---|---|
| Real and tested | Case state machine, Postgres schema and seed, Auth.js sign-in, role permissions with field-level access, audit log with before and after, API authz, server-side booking conflicts, CDT code table and insurance estimator (fees and coverage are assumptions) |
| Real data | Patient identity, payers, conditions, meds, allergies from the public Synthea sample; radiographs from DENTEX (CC BY 4.0); intraoral photos from AlphaDent (Apache-2.0); 3D intraoral scan meshes from ProsthoObjects3D (CC BY 4.0; scans of real patients, see [ATTRIBUTION](ATTRIBUTION.md)) |
| Generated | Appointments, plans, cases, claims, resin use (seeded RNG, no public dental PMS dataset exists) |
| Simulated | Eligibility, clearinghouse, appeal drafts; printer events, scan arrival and AI design are not built |
| Built and checked in a browser | Patient list with instant filter, patient chart with FDI odontogram and undo, treatment plan with insurance breakdown, accept-to-lab creating a case, Today board, eligibility check, Claim Shield with submit, appeal draft, audit log screen, light theme, operatory schedule with drag, keyboard move and conflict rejection, case pipeline board, case page with 3D scan viewer and role hand-offs, Ctrl+K palette |
| Not built yet | Print queue and batching, schedule-aware timing, resin inventory screen, billing ledger and payments, ambient notes, owner reports, live updates, printer simulator, deploy |
| Cut | See [SCOPE.md](SCOPE.md) |

## UX scorecard
Nothing below is claimed until measured. Evidence will be added with the polish pass.

| UX bar item | Status | Evidence |
|---|---|---|
| WCAG AA palette contrast | Measured | `node scripts/contrast.cjs`; brand red on black is 3.62:1 so it is only used for fills and large text |
| Role-aware homes | Partial | Dentist, front desk and manager get a Today board; lab gets its open cases |
| Server-side authz + audit | Pass | Vitest permission and audit tests; Playwright checks 403 on notes, patient pages and the audit log |
| Everything else (speed, palette, undo, live updates, chairside targets, offline) | Not yet built | |

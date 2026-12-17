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

If port 3000 is taken: `npm run dev -- -p 3100`. Setup only seeds an empty database.

**Demo day: stale dates.** The seed books 26 appointments on the day you seed, and the other data is dated around it. On a later day the schedule looks old. `npm run dev` prints a warning when today's schedule is empty. Fix it with either:
- `npm run db:refresh-dates` moves the seeded appointments, cases, claims, notes, recalls and snapshots forward so the seed day becomes today. Nothing is deleted or reset, so your edits stay, and the audit log is not touched. It finds the seed day from the same-day crown visit (or the busiest day), keeps clock times across daylight saving, and does nothing if the data is already current. Add `--dry-run` to see the shift first. **The weekend rule:** dates move by whole Monday to Friday days, never calendar days, so a weekday always lands on a weekday and no visit lands on a Saturday or Sunday. When you run it on a Saturday the seed day lands on Friday, and on a Sunday it lands on Monday, because the practice books weekdays only (so the schedule for today is still empty on a weekend, and `npm run dev` says so). The weekday of a single visit can change (Tuesday moved three business days is Friday); only a shift of whole weeks keeps every weekday. A row already on a weekend stays on a weekend. If you seeded on a weekend, that day's visits stay on a weekend: reseed on a weekday.
- `npm run db:reset` wipes and reseeds, including your edits and the audit log.

| Script | Does |
|---|---|
| `npm test` | Vitest against a separate `practice_test` database |
| `npm run test:e2e` | Playwright against a production build on port 3210. Uses installed Google Chrome, or set `E2E_CHANNEL=chromium` after `npx playwright install chromium` |
| `npm run lint`, `npm run typecheck`, `npm run build` | Checks |
| `npm run db:migrate`, `npm run db:seed`, `npm run db:reset`, `npm run db:refresh-dates` | Database |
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
| Edit demographics (name, city, state) | no | no | yes | no | yes |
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

Notes:
- **Admin has every permission,** including clinical edits, sending claims and approving AI output. That is a demo convenience, not a recommendation: a real admin role would be limited to configuration and audit.
- **Lab tech** sees patient names on cases, and nothing else about the patient.
- **How a refusal looks.** Pages and API routes return a real HTTP 403 (a 403 page, or JSON `{"error":"forbidden"}`), and 401 when not signed in. Buttons and forms use server actions, which cannot change the HTTP status: they return `{ ok: false, status: 403, error }` and the screen shows the message. The same permission check runs in both paths, and the data layer repeats it.
- The role-to-permission map is in code (`src/lib/permissions.ts`) and covered by `src/lib/permissions.test.ts`.

## Known limitations
- **Not HIPAA compliant, not SOC 2 audited, not for clinical use.** Synthetic patients and generated 3D meshes only, plus sample radiographs and photos from public datasets (see [DATASETS](DATASETS.md)). See [COMPLIANCE](docs/COMPLIANCE.md).
- Demo passwords are public; there is no MFA, SSO, lockout or rate limiting.
- The audit log rejects UPDATE and DELETE, but a database owner can still truncate it or drop the trigger.
- Refused button actions show a 403 message instead of changing the HTTP status (see the permission notes above).
- The case pipeline status (`SCANNED` to `SEATED`) is derived from a more detailed workflow stage. `MILLING` is never used. See [ADR 0001](docs/adr/0001-case-status-mapping.md).
- One practice, one time zone. The schedule window is 10 days back to 20 days ahead, 8 AM to 6 PM.
- Eligibility, the claims clearinghouse, appeal drafts and attachments are mocked. Printer and scanner events are simulated.

## What is real, simulated, and left out
Status as of 2026-12-16. Honest list, updated each phase.

**Demo mode (mocked, no live integration):** insurance eligibility, the claims clearinghouse, the appeal letter drafter (a template, not a model), sample claim attachments.

| | State |
|---|---|
| Real and tested | Case state machine, Postgres schema and seed, Auth.js sign-in, role permissions with field-level access, audit log with before and after, API authz, server-side booking conflicts, CDT code table and insurance estimator (fees and coverage are assumptions) |
| Real data | Patient identity, payers, conditions, meds, allergies are synthetic (the public Synthea sample). Radiographs are from the public DENTEX dataset (CC BY 4.0) and intraoral photos from AlphaDent (Apache-2.0); those two are images of real people from research datasets that report ethics approval, attached to fictional patients at random. 3D scan meshes are synthetic and generated in code (`src/lib/mesh-fixtures`) |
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

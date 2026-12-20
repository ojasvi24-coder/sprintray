# SprintRay Concept

> Independent concept project built for a challenge brief. Not affiliated with or endorsed by SprintRay. Demo data, not for clinical use.

**Thesis:** the PMS where the chart, the schedule and the printer are one system. Hero flow: a same-day crown from chart to claim without retyping.

Docs: [SCOPE](SCOPE.md) · [VISION](VISION.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DECISIONS](DECISIONS.md) · [DESIGN](DESIGN.md) · [RECON](RECON.md) · [DATASETS](DATASETS.md) · [AI_LOG](AI_LOG.md) · [PLAN](docs/PLAN.md) · [CHANGES](docs/CHANGES.md) · [DEMO](docs/DEMO.md) · [COMPLIANCE](docs/COMPLIANCE.md) · [INDEX](docs/INDEX.md) · [Demo script](docs/demo-script.md) · [CONTRIBUTING](CONTRIBUTING.md) · [Third-party licenses](THIRD_PARTY_LICENSES.md)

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

## Environment variables
| Variable | Needed | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string. `.env.example` has the local Docker value. |
| `AUTH_SECRET` | yes | Signs sessions. Use a long random value anywhere shared. |
| `AUTH_TRUST_HOST` | behind a proxy or host that sets the Host header | `true` |
| `DEMO_MODE` | no | Exactly `true` shows one-click role sign-in, the role switcher and Reset demo data. Anything else turns them off. |
| `IDLE_MINUTES` | no | Minutes of inactivity before sign-out. Default 30. |
| `STORAGE_DIR` | no | Where uploaded scans are kept on disk. Default `storage/`. |
| `CRON_SECRET` | no | Turns on `POST /api/v1/cron/eligibility`. |
| `ANTHROPIC_API_KEY`, `COPILOT_PROVIDER`, `COPILOT_MODEL` | no | Without a key the assistant runs on a labeled mock. |

## First load with no setup
`npm run start:demo` applies migrations, seeds the sample practice only if the database is empty (200 fictional patients, today's 26 visits, cases, claims, ledger), then starts the server. Open `/login` and pick a role. A deployed copy needs only `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true` and `DEMO_MODE=true`. A manager can put the sample data back with **Reset demo data** on the manager home; it refuses to run if the database holds any real practice.

## Smoke test
`npm run test:e2e -- e2e/walkthrough.spec.ts e2e/onboarding.spec.ts` walks the product: sign up and set up a practice, add a patient, book a visit (and land on the booked day), chart a finding with surfaces and a note, plan and decline an item, chart perio depths, record a payment, print a statement, move a visit through its steps, open the recall list, move a lab case, and see the product tour on a first visit.

## Using it as a real practice
1. Open `/signup`, enter the practice name, time zone and your details. You become the administrator and the practice starts empty.
2. Setup (`/setup`): add chairs and providers. Then invite colleagues from Team (`/admin/team`); you get a one-time link to share (this system does not send email).
3. Add patients (`/patients/new`) and book visits (`/schedule/new`). Upload an STL or PLY scan on any case page.

Practices are isolated from each other: every database query made by the app is limited to the signed-in user's practice (`src/server/tenancy.ts`), and `src/server/tenancy.test.ts` plus `e2e/onboarding.spec.ts` check it. `DEMO_MODE` is now off unless set to `true`. Uploaded scans are stored on local disk in `storage/` (set `STORAGE_DIR` to move it).

Known limits of this step: the patient portal serves only the oldest practice; sign-in has no 2FA, password reset or SSO; there is no email sending; the procedure catalog and fee schedule are shared across practices; scan storage is local disk only.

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
Full overview with module map: [docs/architecture.md](docs/architecture.md).
```mermaid
flowchart LR
  B[Browser] --> P[proxy.ts: session and section 403]
  P --> R[Pages, server actions, route handlers]
  R --> S["src/server and src/modules: permission check, Zod, audit"]
  S --> D[(Postgres via Prisma)]
  S --> X[Demo adapters: eligibility, clearinghouse, messages, AI providers]
  A[Auth.js credentials, bcrypt] --> D
  P -.-> A
  M[src/lib/permissions.ts] -.-> P
  M -.-> S
```
Times are stored in UTC and shown in the practice time zone (`America/Los_Angeles`). Overlapping bookings for an operatory or provider are refused twice: by the server with a readable message, and by a Postgres exclusion constraint.

AI features (staff copilot, patient portal bot, note drafting, ask-your-data) live in `src/modules/{ai,portal,clinical,insights,comms}`. Each has a deterministic mock provider that runs with no key, can be switched off with `FEATURE_COPILOT`, `FEATURE_PATIENT_BOT`, `FEATURE_CLINICAL_ASSIST` or `FEATURE_OPS_AI` set to `false`, and never changes a record without a person approving it. See [docs/architecture.md](docs/architecture.md).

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
| See Insights (metrics, no-show list) | yes | no | yes | no | yes |
| Messages (simulated sends) | yes | yes | yes | no | yes |
| Use the staff copilot | as the signed-in role | as the signed-in role | as the signed-in role | as the signed-in role | as the signed-in role |

The copilot never has more rights than the person using it. Read tools run under that person's permissions; write tools only create a proposal that a person with the right permission approves, and the audit log shows the agent as actor and the approver by id.

Notes:
- **Admin has every permission,** including clinical edits, sending claims and approving AI output. That is a demo convenience, not a recommendation: a real admin role would be limited to configuration and audit.
- **Lab tech** sees patient names on cases, and nothing else about the patient.
- **How a refusal looks.** Pages and API routes return a real HTTP 403 (a 403 page, or JSON `{"error":"forbidden"}`), and 401 when not signed in. Buttons and forms use server actions, which cannot change the HTTP status: they return `{ ok: false, status: 403, error }` and the screen shows the message. The same permission check runs in both paths, and the data layer repeats it.
- The role-to-permission map is in code (`src/lib/permissions.ts`) and covered by `src/lib/permissions.test.ts`.

## Known limitations
- **Not HIPAA compliant, not SOC 2 audited, not for clinical use.** Synthetic and generated patients only, plus sample radiographs from a public dataset (see [DATASETS](DATASETS.md)). See [COMPLIANCE](docs/COMPLIANCE.md).
- **No live AI model has been run.** Every AI feature uses a deterministic mock (keyword routing, templates, rules). A live Anthropic provider is written (`src/modules/ai/liveProvider.ts`) and reads its key from the environment, but it has never been run against the real API. The copilot answers from a fixed set of tools, so it is not a general assistant.
- **No radiograph detector is installed.** The viewer supports zoom, pan, brightness, contrast, a pixel ruler and clinician markup. No AI findings are shown. Dataset annotations are not shipped because they are not in the public validation archive.
- **No-show risk is hand-set rules,** not a trained model. Insights "ask your data" matches a question to one of six fixed metrics by keyword.
- **Patient portal verification is weak by design:** last name plus birth date, a signed 30-minute cookie, in-memory rate limits (they reset when the server restarts). A real portal needs stronger proof of identity.
- **Mobile performance:** Lighthouse mobile performance on the front-desk page is 78 under 4x CPU throttling, below the 90 goal. Desktop scores and accessibility results are in [docs/reports/lighthouse.md](docs/reports/lighthouse.md). Insights, Messages, Inbox and the patient chart were not measured.
- **Schedule cards:** appointment blocks are excluded from the axe label-in-name rule (the visible text is shorter than the full spoken label). A known gap, documented in `e2e/shell.spec.ts`.
- **Module layout is partial.** Newer features live in `src/modules`. Scheduling, patients, cases, billing and inventory code is still in `src/server` and `src/components`.
- Demo passwords are public; there is no MFA, SSO or lockout on staff sign-in.
- The audit log rejects UPDATE and DELETE, but a database owner can still truncate it or drop the trigger.
- Refused button actions show a 403 message instead of changing the HTTP status (see the permission notes above).
- The case pipeline status (`SCANNED` to `SEATED`) is derived from a more detailed workflow stage. `MILLING` is never used. See [ADR 0001](docs/adr/0001-case-status-mapping.md).
- One practice, one time zone. The schedule window is 10 days back to 20 days ahead, 8 AM to 6 PM.
- The migration that renames procedure codes (`cdtCode` to `procedureCode`, D-codes to SR-codes) was only run on fresh databases. Its data remapping has not been run against a database that held old D-codes.

## What is real, simulated, and left out
Status as of 2026-12-17. Honest list, updated each phase.

**Demo mode (mocked, no live integration):** insurance eligibility, the claims clearinghouse, appeal drafts, text and email sending (Messages only records the attempt), every AI feature (deterministic mocks), printer and scanner events.

| | State |
|---|---|
| Real and tested | Case state machine, Postgres schema and seed, Auth.js sign-in, role permissions with field-level access, audit log with before and after, API authz, server-side booking conflicts, internal procedure catalog (own `SR-nnn` codes, no ADA CDT) and insurance estimator (fees and coverage are assumptions), copilot guardrails, redaction, retriever and approval flow (31 eval tests), portal abuse tests, note drafting rules |
| Data from outside | 30 simulated patients from the public Synthea sample (MITRE). 28 panoramic radiographs from the public DENTEX dataset (CC BY 4.0, ethics approval reported in its paper), 12 intraoral photos from AlphaDent, and 8 intraoral 3D scans from ProsthoObjects3D (CC BY 4.0), all of real people from public datasets, attached to fictional patients at random. Full source checks in [DATASETS](DATASETS.md) |
| Generated here | About 170 more patients, 12 months of visits, the ledger, plans, recalls, cases, claims, resin use, all staff and practice details |
| Built and checked in a browser | Design system and shell, dashboard, patient list and chart, odontogram, treatment plan with estimate, radiograph viewer, note drafting with signature, schedule, case pipeline and 3D viewer, copilot panel with approval cards, patient portal chat, staff inbox, Insights, Messages, claims and appeal drafts, audit log, light and dark themes |
| Not built | Payments and statements, inventory reorder screen, live updates, printer simulator UI beyond case states, real integrations, deployment |
| Cut | See [SCOPE.md](SCOPE.md) |

## UX scorecard
Nothing below is claimed until measured. Evidence will be added with the polish pass.

| UX bar item | Status | Evidence |
|---|---|---|
| WCAG AA palette contrast | Measured | `node scripts/contrast.cjs`; brand red on black is 3.62:1 so it is only used for fills and large text |
| Role-aware homes | Partial | Dentist, front desk and manager get a Today board; lab gets its open cases |
| Server-side authz + audit | Pass | Vitest permission and audit tests; Playwright checks 403 on notes, patient pages and the audit log |
| Accessibility (axe, WCAG 2 A and AA tags) | Pass on login, About, front desk, patients, cases, claims, copilot, both themes | `e2e/shell.spec.ts`, `e2e/copilot.spec.ts` (schedule cards excluded for one rule, see limitations) |
| Lighthouse | Desktop performance 98 to 100, accessibility 100; mobile front-desk performance 78 | [docs/reports/lighthouse.md](docs/reports/lighthouse.md) |
| Palette, shortcuts, chairside width (1024) and mobile layout | Built, checked in Playwright at 1024 and 390 | `e2e/shell.spec.ts` |
| Live updates, offline | Not built | |

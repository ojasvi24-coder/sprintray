# SprintRay Practice (concept prototype)

> Concept prototype built for the SprintRay engineering challenge. Not an official SprintRay product. Demo data, not for clinical use.

**Thesis:** the PMS where the chart, the schedule and the printer are one system. Hero flow: a same-day crown from chart to claim without retyping.

Docs: [SCOPE](SCOPE.md) · [VISION](VISION.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DECISIONS](DECISIONS.md) · [DESIGN](DESIGN.md) · [RECON](RECON.md) · [DATASETS](DATASETS.md) · [AI_LOG](AI_LOG.md)

## Quickstart
```bash
npm install
npm run db:setup     # migrates and seeds data/practice.db (local SQLite)
npm run dev          # http://localhost:3000, pick a role on /login
```
Production needs `SESSION_SECRET` set (the server refuses to start without it). Hosted DB: set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
Other scripts: `npm test`, `npm run typecheck`, `npm run lint`, `npm run data:fetch` (re-fetch the public datasets and rebuild the shipped samples).

## What is real, simulated, and left out
Status as of Phase 2 (foundation). Honest list, updated each phase.

| | State |
|---|---|
| Real and tested | Case state machine, DB schema and seed, signed sessions, role permissions with field-level access, audit log, API authz, CDT code table and insurance estimator (fees and coverage are assumptions) |
| Real data | Patient identity, payers, conditions, meds, allergies from the public Synthea sample; radiographs from DENTEX (CC BY 4.0); intraoral photos from AlphaDent (Apache-2.0); 3D intraoral scan meshes from ProsthoObjects3D (CC BY 4.0) |
| Generated | Appointments, plans, cases, claims, resin use (seeded RNG, no public dental PMS dataset exists) |
| Simulated (not built yet) | Printer events, scan arrival, AI design |
| Built and checked in a browser | Patient list with instant filter, patient chart with FDI odontogram and undo, treatment plan with insurance breakdown, accept-to-lab creating a case, operatory schedule with drag, keyboard move and conflict rejection, case pipeline board, case page with 3D scan viewer and role hand-offs, Ctrl+K palette |
| Not built yet | Print queue and batching, schedule-aware timing, resin inventory screen, billing ledger and claim screens, AI features, live updates, printer simulator, Playwright e2e, deploy |
| Cut | See [SCOPE.md](SCOPE.md) |

## UX scorecard
Nothing below is claimed until measured. Evidence will be added with the polish pass.

| UX bar item | Status | Evidence |
|---|---|---|
| WCAG AA palette contrast | Measured | `node scripts/contrast.cjs`; brand red on black is 3.62:1 so it is only used for fills and large text |
| Role-aware homes | Partial | Four role landing pages with live counts |
| Server-side authz + audit | Pass | HTTP tests in the Phase 2 report: 401, 400, 403-style field gating, audit rows |
| Everything else (speed, palette, undo, live updates, chairside targets, offline) | Not yet built | |

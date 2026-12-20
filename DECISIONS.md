# DECISIONS.md

Format: decision, options considered, choice and why.

1. **Thesis.** Options: generic PMS; AI scribe; lab case tracker; chair-to-printer PMS. Chose chair-to-printer: it is the seam no public SprintRay product covers and it uses their hardware advantage.
2. **Scope.** Options: wide Tier 1-3 parity PMS; one deep hero flow. Chose hero flow "same-day crown": a 3 minute demo needs a coherent story, and 6 days cannot make breadth flawless.
3. **Stack.** Next.js, TypeScript, Drizzle, libSQL, Tailwind. Boring for the core; novelty is in the workflow engine and AI.
4. **Database on Vercel.** Options: SQLite file (read-only/ephemeral on serverless); Turso libSQL hosted; Vercel Postgres/Neon. Chose libSQL: file in dev, Turso in prod, same code. Needs a Turso account (user action, or fall back to seeded `/tmp` DB that resets). Postgres remains the scale path.
5. **Realtime.** SSE locally; polling the event table on Vercel because instances do not share memory. Same client API.
6. **Scan meshes.** NC-licensed datasets rejected (DATASETS.md). Superseded by 18.
7. **Odontogram.** Adopt MIT react-advanced-odontogram behind our wrapper rather than build from scratch (saves about a day). Fallback: own SVG chart if adult+primary support or license of artwork fails review.
8. **Calendar.** Custom operatory-column day grid with drag to reschedule. FullCalendar's resource timeline is paid, and the free core lacks operatory columns.
9. **Claims.** Mock 837D via pinned cosyte/x12 behind `ClaimsAdapter`. Static fee schedule and estimates are assumptions, not real payer rules.
10. **AI.** Anthropic API with typed JSON output, mock fallback, human approval, evals. No AI writes clinical data without approval.
11. **Time estimates.** Print, wash and cure durations are configurable heuristics, not SprintRay specs. Marked as assumptions in the UI settings and docs.
12. **Auth.** Seeded demo accounts per role with signed session cookie, plus a one-click role switcher in demo mode. Not production auth.
13. **Synthea.** Cut. Java dependency and medical (not dental) focus; Faker plus a hand-written history generator is enough.
14. **Naming.** "SprintRay Practice" shown with a concept-prototype footer; text wordmark, no SprintRay assets.

15. **Next.js Cache Components off.** The scaffold enabled `cacheComponents`; it forbids `dynamic = "force-dynamic"` and needs Suspense around all cookie-based reads. Every screen here is per-user live data, so the feature buys nothing. Revisit for static marketing pages (privacy, credits).
16. **Procedure codes.** CDT codes and descriptors belong to the ADA, so the app embeds none. `src/domain/procedures.ts` is our own catalog with internal codes (SR-nnn) and our own names, behind a `ProcedureCodeSet` interface so a licensed set can be plugged in. Fees, coverage class per procedure, 100% preventive coverage and a $50 deductible are assumptions. One `estimate()` function produces the insurance breakdown for both the seed and the UI.
17. **Seed data provenance.** Patient identity, payer, conditions, medications and allergies come from the public Synthea sample (MITRE). No public dental PMS dataset exists, so appointments, plans, cases, claims and resin use are generated from a seeded RNG and labeled as such. Clinical images come from DENTEX (CC BY 4.0) and AlphaDent (Apache-2.0).

18. **Scan meshes: generated in code.** ProsthoObjects3D (CC BY 4.0) was used for a while and then removed: its scans are from real patients with no stated consent, which conflicts with "synthetic patients only". Meshes are now generated in `src/lib/mesh-fixtures` (crown-like, bridge-like, cube, deliberately broken, and a 200,000 triangle ring), served at `/meshes/fixture-<name>.glb`. This is the option DATASETS.md first recommended. See DATASETS.md for what was evaluated.
19. **Odontogram is our own.** Decision 7 planned to wrap react-advanced-odontogram. I built a keyboard-accessible button grid in FDI notation instead (`ChartWorkspace`): 44px targets, a screen-reader label per tooth, and no unreviewed bundled artwork or adult/primary question. Cost: no anatomical tooth drawings yet. The library stays a candidate if time allows.
20. **Hand-offs by role.** Case events are gated by permission (`EVENT_PERMISSION`): the dentist signs off the design, the lab runs print, wash and cure, front desk or manager bills. Delivery generates the claim line from the plan item. This makes the role switcher a demo of the workflow, and a test covers it.
21. **Postgres, Prisma and Auth.js** (supersedes 3, 4 and 12). Asked for a real, secured backend. Booking overlaps are enforced by a Postgres exclusion constraint as well as in code. The SQLite version remains on `upgrade/p0`.

22. **Tenancy in the data layer.** Options: add a practice filter at all 132 query sites; Postgres row-level security; a Prisma client extension. Chose the extension (`src/server/tenancy.ts`): every query through `getDb()` gets the practice added from the session (or an explicit `runWithPractice`), and a query with no practice throws in production. Row-level security is the next layer and is not built. Child tables are scoped through their patient or case. The procedure catalog stays shared. The scope store lives on `globalThis` because the production bundle can load the module twice.
23. **Demo mode is opt-in.** `DEMO_MODE` must be exactly `true`; before, anything but `false` turned it on.
24. **Invitations without email.** There is no email provider, so an administrator copies a one-time link (7 days, only its hash is stored). Real sending needs a configured provider.
25. **Scan upload.** STL and PLY are checked by content (size must match the triangle count for binary STL), capped at 150 MB, stored on local disk, served only through an authenticated, audited route.


26. **Competition pass: dates on the practice clock.** A case delivered at 9:14 PM Pacific on Dec 18 stored a service date of Dec 19 because the date came from UTC. Service dates, recall due dates and claim dates now come from `zonedParts(now, practiceTimeZone)`. Test: `src/server/dates.test.ts`.
27. **Notes cannot be signed incomplete.** Signing needs all of S, O, A and P filled in and free of the placeholder text; both the new-note path and the sign-existing-note path check it on the server. Exam findings (percussion, palpation, cold test, EPT, probing) sort into Objective. Signed notes show on the patient page.
28. **Claim Shield knows the payer.** Narrative, X-ray, frequency, bundling and timely-filing rules apply to insurance claims only; a self-pay bill still needs a valid tooth and surfaces. `recordGaps` warns about a missing exam or X-ray while the plan is accepted and again at delivery, from the same rule data.
29. **Repeated reads are one audit event.** The same person reading the same record twice within 2 seconds (a render and its refetch, or a prefetch and the visit) is recorded once. Writes are never merged. The window is a constant in `src/server/audit.ts`.
30. **Role switcher is built from providers.** In demo mode the switcher lists the practice's own dentists and hygienists, so a provider added in setup can be switched to; a demo login is made for it on first use. Real accounts are never offered. Front desk, lab and manager entries appear only where the practice has no real account for that role.
31. **Procedure codes stay our own.** The request asked for real CDT codes. The ADA owns CDT and its descriptors and licenses them, so the app keeps its own SR-nnn codes and plain names behind `ProcedureCodeSet`, and the Fee schedule page says so. A licensed practice swaps in its set. Revisit with the ADA license in hand.
32. **Billing records, it does not move money.** Payments are entered by staff as cash, check, card or other; there is no card processor. Charges post to the ledger when a claim is sent (once), insurance payments post against the claim and mark it paid, and Insights reads the same ledger. Self-pay claims skip the clearinghouse.
33. **The schedule opens on a working day.** When today is a weekend or the practice is closed, the board and the booking form open on the next working day, so a first look is never an empty grid. A conflict message names the blocking visit and offers the next free slot in one click.
34. **Medical alerts are three short lists.** Allergies, conditions and medications show as chips, each editable by roles that write the chart, and every change is audited. The old red paragraph is gone.
35. **Every toast clears itself after about five seconds** and can be closed sooner. Errors that belong to a button (such as signing a note) sit next to that button and are scrolled into view.

**Update 2026-12-20 (supersedes 18 for the demo).** The owner restored the 8 ProsthoObjects3D scans and the 12 AlphaDent intraoral photos in the public demo, on the owner's judgement that the public-dataset licenses allow it. The consent concern in 18 is unchanged: neither record states consent for the scans. The app says on the case page, /credits and /privacy that these are real people from public datasets. Generated meshes stay for tests and upload checks.

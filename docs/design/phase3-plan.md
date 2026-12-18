# Phase 3 plan

Branch `feat/phase3`, from `backend/postgres` (tip 6de4b45). Local only, nothing pushed.

## Current state (10 lines)

1. Next.js 16 App Router, Prisma 7 on Postgres, Auth.js, five demo roles, a permission matrix with real 403s from `src/proxy.ts`.
2. Screens: Today (per role), Patients and chart, Schedule, Cases and case detail, Claims, Audit log. About 10 routes, one flat `src/components` folder.
3. Styling is Tailwind 4 with hand-written tokens in `src/design/tokens.ts` and Roboto. No Radix, no framer-motion, no chart library, no light or dark parity work beyond a cookie toggle.
4. Shell is a single top nav bar with a Ctrl+K palette and a shortcut sheet. There is a top banner bar and a footer that names the real company in marketing-like wording.
5. The wordmark reads "SprintRay Practice" with a "Concept prototype" tag. Rule 1 asks for plain "SprintRay" plus a "Concept" tag, no banner, and a specific footer line.
6. `src/domain/cdt.ts` embeds CDT code numbers. Rule 4 forbids that without a verified license, so it must become our own catalog behind an adapter.
7. Phase 2 pieces that exist: generated 3D meshes and a verified viewer with a Playwright smoke test, `PrintJob` and case state machine, `AiAction` table, audit log (append only), a mock/live `LLMProvider` for claim appeals.
8. Phase 2 pieces that are missing: design proposals, and any approval-gated agent (tools, proposed action cards, agent-as-actor audit). Workstream 4 builds the minimum of these.
9. Data: DENTEX and AlphaDent images plus Synthea-derived patients are in the repo. Their records in DATASETS.md predate the three-part check in rule 2, so they are re-verified in Workstream 3 before they are kept.
10. Tests: 111 unit tests (vitest, real Postgres), Playwright for schedule, demographics and the viewer. No axe, no Lighthouse run, CI exists in `.github/workflows/ci.yml`.

## Honest scope note

Eight workstreams is far more than one working session. Order below is by risk and by how much the non-negotiable rules constrain everything else. Anything not finished is listed in the final report as not done, not hidden.

## Order of work

0. Rules first (small, cross-cutting): identity text, footer, About, Data and Credits, CDT adapter, THIRD_PARTY_LICENSES and NOTICE.
1. WS1 design system and shell.
2. WS2 module layout (moves files, so done before new feature code lands).
3. WS3 data audit and seed.
4. WS4 staff copilot (also yields the missing agent pieces).
5. WS5 patient bot, WS6 clinical assist, WS7 operations and insights.
6. WS8 runs alongside: tests, CI, docs, screenshots, README.

## Per workstream

### Rules pass
- Wordmark: text "SprintRay" and a "Concept" chip that never hides, at every width.
- Remove the banner in `src/app/layout.tsx`. No warning popups anywhere. Truthful wording moves to About, Data and Credits and the footer.
- Footer line, exactly: "Independent concept project built for a challenge brief. Not affiliated with or endorsed by SprintRay."
- `/about` and `/credits` (renamed Data and Credits) listing every data source, the generated content, and the third-party code.
- CDT: replace `src/domain/cdt.ts` with `src/modules/billing` catalog using internal codes (`SR-xxx`) and our own names, behind a `ProcedureCodeSet` interface. A licensed set can implement the interface later. The estimate and claim rules use the interface only.
- `THIRD_PARTY_LICENSES.md` and `NOTICE` from the installed packages' real license files.

### WS1 design system and shell
- Add Radix primitives, framer-motion, a chart library (recharts), Geist via `next/font`. Define type scale, 8px spacing, radius and elevation tokens, an original palette with one accent, light and dark.
- Collapsible sidebar by group (Overview, Clinical, Operations, Finance, Insights, Admin); top bar with search palette, notifications, theme toggle, user menu with role.
- Bento dashboard, animated counters and charts, skeletons, empty states, toasts, shortcut overlay, reduced-motion respected.
- 1024px chairside layout and usable mobile. axe checks in Playwright. Lighthouse run and reported as measured.

### WS2 information architecture
- Move to `src/modules/{scheduling,patients,clinical,cases,billing,inventory,comms,insights,admin,ai}` and `src/ui`. Do it with `git mv` in one commit with no behavior change, tests green before and after.
- `docs/INDEX.md`, architecture overview with Mermaid, ADRs, CONTRIBUTING, feature flags for AI (env driven).

### WS3 data
- Verify each candidate against its official page for license, de-identification basis, and open access. Record in `docs/DATASETS.md` (URL, license, used, changed, verdict). Failing or unverifiable sources are dropped and replaced by generated data.
- Import scripts with checksums. Generated content lives in `src/modules/*/generated` or `prisma/generated`, separate from imported content.
- Seed to about 200 patients, 12 months of appointments, plans, ledger, plans, inventory, cases at every stage, recalls. All names, phones, emails, addresses, insurance IDs and birth dates generated.

### WS4 staff copilot
- Provider interface with a deterministic mock and an env-keyed live provider. Zod-typed tools with role checks. Read tools run; write tools return a proposed action card that a human approves. Audit rows carry agent as actor and human as approver. Redaction layer with tests. KB under `docs/kb` with a tested retriever. 25 scenario eval run in CI, results to `docs/research/copilot-eval.md`.

### WS5 patient bot
- Public `/portal` with a chat widget, rate-limited verification, access only to the verified patient's own appointments, escalation with transcript, emergency guidance without diagnosis, injection and abuse tests.

### WS6 clinical assist
- SOAP draft from pasted or dictated text (mock provider), clinician edits and signs. Radiograph viewer with zoom, pan, brightness, contrast, measure, overlay labeled "Dataset annotations (demo)" only if the dataset annotations are verified usable; no live detection. Treatment plan builder with phases and a rules-based insurance estimate.

### WS7 operations and insights
- Rules-based no-show score, labeled as rules. No trained model unless a verified public dataset is found. Claims scrubber (exists, extended), appeal drafts (exists). Comms center, simulated sends. Insights with a fixed metrics tool list, no model-written SQL.

### WS8 quality
- Unit tests per module, Playwright golden path from `docs/demo-script.md`, axe, screenshots, CI, README with permission matrix, provenance and known limitations, debugging log entries for real bugs.

## Definition of done per PR

Typecheck, lint and tests pass on a fresh database; a short PR file in `docs/pr/`; known gaps listed in that file.

## Status (2026-12-17)

| Item | State |
|---|---|
| Plan, rules pass | done ([PR 0](../pr/00-rules-pass.md)) |
| WS1 design system and shell | done, mobile performance 78 is below target ([PR 1](../pr/01-design-system-shell.md)) |
| WS2 modules, docs hub, ADRs, flags | partial: docs, ADRs, flags done; older code not moved into `src/modules` ([ADR 0004](../adr/0004-module-layout.md)) |
| WS3 data audit and seed | partial: Synthea verified, 200-patient seed built; other candidate sources not evaluated, no new import scripts ([PR 6](../pr/06-seed-and-data.md)) |
| WS4 staff copilot | done with mock provider, live provider unrun ([PR 2](../pr/02-copilot.md)) |
| WS5 patient portal bot | done ([PR 3](../pr/03-patient-portal.md)) |
| WS6 clinical assist | partial: viewer and SOAP done, plan explanation drafter not built ([PR 4](../pr/04-clinical-assist.md)) |
| WS7 operations and insights | partial: insights, no-show rules, messages done; scrubber extension and AI appeal draft not built ([PR 5](../pr/05-insights-and-messages.md)) |
| WS8 quality and docs | README, demo script, golden-path spec, axe, Lighthouse (partial) done; CI already runs typecheck, lint, Vitest (eval included), build and Playwright (axe included) |

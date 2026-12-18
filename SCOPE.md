# SCOPE.md

Principle: depth over breadth. One hero workflow, made the smoothest dental software flow a SprintRay engineer has seen. Everything else supports it or is cut.

## Hero flow: "Same-day crown, start to finish"
Storyboard (target: 3 minute demo, as few screens as possible, nothing retyped):
1. **Front desk home**: Maria Alvarez is checked in for a 10:00 crown prep. One tap "Start visit" opens the chairside view.
2. **Chart**: dentist taps tooth 19 on the odontogram, sets "existing: fractured cusp, needs full coverage". Primary action: "Plan crown".
3. **Plan item**: treatment item created with CDT SR-401 prefilled, fee and insurance estimate prefilled. AI suggests indication "Cemented restoration (crown)" and kit "Arch Kit", with confidence and reasons. Dentist accepts in one tap.
4. **Case opens**: pipeline Scan, Design, Print, Wash, Cure, QC, Deliver, Bill. Scan arrives (simulated Foundation/Cloud Drive event). The 3D viewer shows the mesh.
5. **AI design** (simulated, labeled): proposal appears, dentist approves.
6. **Print**: case is auto-batched into an Arch Kit job. Queue shows estimated ready time. The schedule shows the delivery slot snapped to that time; if the ETA slips past the slot the front desk gets a live warning.
7. **Wash and cure** tracked by the printer simulator over SSE. Resin used is deducted from the tank and the lot is attached to the patient record.
8. **Deliver**: one tap. Claim line SR-401 with material cost, margin and narrative is generated, patient ledger updated.

## Tiers
**Tier 1, must be flawless:** patient record, schedule, odontogram charting, treatment plan, case pipeline and print queue (hero flow), claim line generation, command palette and global search.
**Tier 2, strong but lighter:** AI visit notes, AI treatment plan assistant, resin inventory, billing ledger, radiograph and 3D viewers.
**Tier 3, fake or simulated, clearly labeled:** insurance eligibility, real printer integration (simulator only), one reporting dashboard.
**Cut:** patient portal, payments, multi-location (documented in ARCHITECTURE only), DICOM and CBCT, voice dictation, no-show prediction, Synthea, perio charting beyond notes, inventory purchasing, HIPAA-certified hosting. Reasons: none of these appear in the hero flow, and each has real depth we could not do well in 6 days. The cut list goes in the pitch.

**Cutting rule:** if behind, drop Tier 2 before touching Tier 1 quality. Re-plan at end of each day.

## Per-screen rule
Before building a screen, write a one-line job to be done and a happy path of at most 3 steps (kept in `docs/screen-jobs.md`). More steps means redesign.

## UX bar (checklist, results go in the README scorecard)
- [ ] Interactions respond under 100 ms (optimistic UI); page transitions under 300 ms; no layout shift; skeletons not spinners. Evidence: Lighthouse and Playwright timings.
- [ ] Command palette (Ctrl/Cmd+K): patients, cases, appointments, actions. Every primary action has a discoverable shortcut.
- [ ] Zero dead ends: each screen has one obvious next action; empty states teach and offer an action.
- [ ] Undo over confirm (toast with Undo). Confirmations only for irreversible clinical or financial writes.
- [ ] Never retype: chart to plan to case to claim carries data. AI drafts, human approves in one tap.
- [ ] Chairside: 44px+ targets, readable at arm's length, one-handed tablet use, dark and light.
- [ ] Live: queue, schedule, case status update via SSE.
- [ ] Resilient: offline and error states, autosave drafts, no lost work on refresh, AI mock fallback.
- [ ] Motion 150-250 ms, consistent easing, reduced-motion respected. WCAG AA, full keyboard access.
- [ ] Information design: status is color plus icon plus label; pipeline visible at a glance.
- [ ] Role-aware homes: dentist, front desk, lab tech.

## Daily plan (25 percent buffer each day)
- Dec 15-16: recon (done), scope lock, docs, design system.
- Dec 17: foundation, seed data, patients, schedule.
- Dec 18: odontogram, treatment plan, case pipeline.
- Dec 19: print queue and batching, AI features, live updates.
- Dec 20: polish against UX bar, tests, deploy, demo mode.
- Dec 21: video, pitch, README, clean-browser verification, submit before EOD.

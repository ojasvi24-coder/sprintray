# Screen jobs

One line per screen: the job to be done, then the happy path in 3 steps or fewer. A screen that cannot
state its job in one line does not get built. Hero flow: same-day crown, start to finish.

| Screen | Job to be done | Happy path (max 3 steps) |
|---|---|---|
| Role home (`/dentist` etc.) | "Show me what needs me next, without me hunting." | 1. Land on home. 2. Click the top item. 3. Arrive on the right screen with context. |
| Command palette (Ctrl/Cmd+K) | "Get me to any patient, case, or action without the mouse." | 1. Ctrl+K. 2. Type 2 to 3 letters. 3. Enter. |
| Patients list | "Find a patient and see who matters today." | 1. Type in search. 2. Arrow to result. 3. Enter opens the chart. |
| Patient chart | "Everything clinical about this person on one screen, with the next action obvious." | 1. Open patient. 2. Tap a tooth. 3. Record a finding. |
| Odontogram | "Record what I see on a tooth in two taps." | 1. Tap tooth. 2. Pick condition. (Undo is always one keystroke away.) |
| Schedule | "See the day by chair and fix conflicts by dragging." | 1. Open today. 2. Drag appointment to a free slot. 3. Undo if wrong. |
| Treatment plan | "Turn a diagnosis into an accepted plan with the patient's cost shown honestly." | 1. Add procedure to tooth. 2. See insurance breakdown. 3. Accept and send to lab. |
| Case page | "Where is this restoration, and what is blocking it?" | 1. Open case. 2. Read stage and ETA. 3. Take the one offered action. |
| Print queue | "Keep the printers full and the same-day cases on time." | 1. Open queue. 2. Accept the suggested batch. 3. Start the print. |
| Billing ledger | "Know what is owed, by whom, and what is stuck." | 1. Open ledger. 2. Open a rejected claim. 3. Fix and resubmit. |
| Claim (837D preview) | "Send a clean claim without retyping anything." | 1. Open claim (lines pre-filled from the case). 2. Review. 3. Submit. |
| Resin inventory | "Know what is left, and trace a tank to the cases that used it." | 1. Open inventory. 2. Click a lot. 3. See cases that used it. |
| Audit log (manager) | "Show who looked at what, and when." | 1. Open audit. 2. Filter by patient or user. |

## Same-day crown, start to finish (hero)
1. **Front desk** checks the patient in (schedule). 2. **Dentist** opens the chart, charts tooth 36,
   plans a crown (plan shows the insurance share). 3. Acceptance **creates the case**; the scan
   arrives, the design is approved. 4. The **queue** suggests a batch and a start time that fits the
   appointment; the printer simulator advances it live. 5. The case reaches **delivered**; the claim
   line (SR-401) is generated from the case and the resin lot is on it. No retyping at any step.

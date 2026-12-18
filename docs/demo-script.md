# Demo script: the golden path

Start clean: `npm run db:reset`, then `npm run dev`. All patients are synthetic or invented. Everything marked "Demo mode" is simulated. Password for every demo user: `Demo-Practice-2026!` (one click on the login page).

| # | Step | Who | What you should see | Automated by |
|---|---|---|---|---|
| 1 | Open the copilot (top bar), ask "Show me the gaps tomorrow". It lists free chair time and proposes a booking from the recall list | Sam Okafor, front desk | A proposed action card marked "AI draft", "not done yet" | `e2e/copilot.spec.ts` |
| 2 | Approve the proposal | Sam | "Approved. Recorded in the audit log." The visit appears on the schedule | `e2e/copilot.spec.ts` |
| 3 | Open a patient with a radiograph. Zoom, measure, mark | Dr. Priya Raman | Viewer says no detector is installed; the ruler is in image pixels, uncalibrated | `e2e/clinical.spec.ts` |
| 4 | Paste or dictate a visit summary, press Draft SOAP, edit, sign | Priya | Draft with "AI draft" chips; the assessment is left empty for you; signing creates the note | `e2e/clinical.spec.ts` |
| 5 | Plan a crown on a tooth | Priya | Plan row with an insurance estimate ("plan pays about ...") | `e2e/clinical.spec.ts` |
| 6 | Open a case, view the 3D scan (generated mesh) | Priya | The viewer draws a crown shape | `e2e/viewer.spec.ts` |
| 7 | Move a case forward in the print queue | Dana Whitfield, lab tech | "Done: ..." and the stage changes | `e2e/golden.spec.ts` |
| 8 | Open `/portal` signed out. Ask about hours, request an appointment, ask for a person | Patient (synthetic) | Verification is required for visits; request and escalation arrive in the staff Inbox with the transcript | `e2e/portal.spec.ts` |
| 9 | Open Messages and press Send (simulated) | Sam | Toast "Demo mode: nothing was sent"; the attempt shows in Recent simulated sends | `e2e/golden.spec.ts` |
| 10 | Open Insights, ask "What is our no-show rate?", then ask something off-list | Jordan Lee, admin | A metric card; then a refusal that lists what it can answer. No query is built from the question | `e2e/golden.spec.ts` |
| 11 | Open the audit log | Jordan | Rows for the copilot (agent), the approver, insights questions and simulated sends | `e2e/copilot.spec.ts`, `e2e/golden.spec.ts` |
| 12 | Sign in as the lab tech and open Insights, Messages, Claims, Audit | Dana | A real 403 on each | `e2e/golden.spec.ts`, `e2e/schedule.spec.ts` |

Keys: Ctrl or Cmd + K opens the palette, `?` lists shortcuts, `g` then a letter jumps to a screen.

Run it all: `npm run test:e2e`.

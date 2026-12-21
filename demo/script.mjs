// Single source of truth for narration and captions. No em dashes, no CDT text, fictional data only.
export const SECTIONS = [
  { id: "start", chip: "Clinic", label: "Start here", say: "New here? Start here walks you through six real tasks, and a quick tour shows you around!", caps: ["A guided start for every new visitor", "0 of 6 steps done"] },
  { id: "today", chip: "Clinic", label: "Today", say: "Today gives the dentist a plain language morning briefing, and even reads it aloud. Switch to front desk, and watch the whole workspace adapt!", caps: ["A morning briefing in one sentence", "Same app, a different workspace"] },
  { id: "patients", chip: "Clinic", label: "Patients and chart", say: "Find any patient in seconds! The chart shows all thirty two teeth, in Universal or FDI numbering. Chart a finding and it feeds the treatment plan.", caps: ["Search, open, chart", "Universal or FDI numbering", "A finding becomes a plan"] },
  { id: "scribe", chip: "Clinic", label: "Scribe", say: "Dictate a visit. The scribe sorts your words into a note, flags consent wording and prompts for allergies. You just review, edit and sign!", caps: ["Dictate. Review. Sign.", "Consent wording is flagged"] },
  { id: "xray", chip: "Clinic", label: "Scan and X-ray", say: "Radiographs get a clearly labeled demo overlay for review. On a claim, an attached X-ray shows the records are in place.", caps: ["Demo overlay on the radiograph", "X-ray attached, proof on the claim"] },
  { id: "scan3d", chip: "Clinic", label: "3D scans", say: "Now the fun part, the 3D scan! This is a real intraoral scan from a public research dataset. Grab it, spin it, zoom right in on the preparation. The viewer checks the mesh for holes and flipped faces, and prepares it for printing.", caps: ["A real intraoral scan, in the browser", "Drag to orbit, scroll to zoom", "Print prep, ready for the lab"] },
  { id: "cases", chip: "Lab", label: "Lab cases", say: "Every case runs an eleven stage pipeline. See overdue work and the predicted ready time. Deliver it, and look at that, a claim drafts itself!", caps: ["Eleven stage lab pipeline", "Overdue work, flagged", "Predicted ready time, an estimate", "Delivered, and a claim drafts itself"] },
  { id: "schedule", chip: "Clinic", label: "Schedule", say: "The schedule shows every chair and provider. Book a visit with provider and chair filled in, and a conflict names who is there and offers the next free slot.", caps: ["Day view by chair", "A conflict names who is there", "Next free slot, offered"] },
  { id: "ai", chip: "AI", label: "Copilot and Control K", say: "Press Control K and ask in plain words. You get a Not done yet card, and a human approves. Then open Copilot, and just ask! Who owes the most, and it reads the balances. Ask about policy, and it answers from the practice documents, with the source. Ask for a reminder, and it drafts one that waits for your approval.", caps: ["Type a request", "Not done yet. Approve, Edit, Cancel", "AI proposes. People approve.", "Who owes the most, from real balances", "Policy answers, with the source", "A drafted reminder. Approve or reject."] },
  { id: "messages", chip: "Clinic", label: "Messages and inbox", say: "Patient requests land in the inbox. A reply is drafted, but a person always reads it and sends it.", caps: ["Requests in one inbox", "Drafted by the app, sent by a person"] },
  { id: "explain", chip: "AI", label: "Plan explainer", say: "Explain the plan to the patient, in plain English, in Spanish, or in Hindi. Template text, flagged for staff to check.", caps: ["English", "Spanish", "Hindi"] },
  { id: "claims", chip: "Billing", label: "Claims", say: "Claim Shield scores denial risk before you send. Fix all walks through every gap. Post the insurance payment, and boom, the claim flips to paid!", caps: ["Denial risk, before sending", "Fix all", "Paid"] },
  { id: "money", chip: "Billing", label: "Money that reconciles", say: "The ledger shows the payment just posted on the claim. The fee schedule and aging report read the same records, with search, age filter and CSV export.", caps: ["Patient ledger: the claim payment", "Fee schedule", "Aging report, search, filter, CSV"] },
  { id: "insights", chip: "Billing", label: "Insights", say: "Insights turns the same records into production, collections, no show rates and case turnaround.", caps: ["Production and collections", "Turnaround and no shows"] },
  { id: "trust", chip: "Trust", label: "Trust", say: "Every action lands in an append only audit log. Each role sees only what it needs. Every AI output is labeled, and works without a live model.", caps: ["Append only audit log", "Role based workspaces", "Template, Demo, Estimate: every output labeled"] },
  { id: "speed", chip: "Trust", label: "Speed", say: "And it is quick! Pages open fast and navigation feels instant. These timings are measured on this screen.", caps: ["Measured page loads", "Instant navigation"] },
];
export const CHIPS = ["Clinic", "Lab", "Billing", "AI", "Trust"];
export const HOOK = "A dentist's day, without the busywork.";
export const DISCLAIMER = "Independent concept project, not affiliated with SprintRay";
export const MONTAGE = [
  "AI proposes. It never acts without approval, never diagnoses, never prescribes.",
  "Claim denial prevention before submission, not after.",
  "Chart, scan, lab and billing in one workflow for digital dentistry.",
  "Patient plans in the patient's language.",
  "Role based workspaces with an audit trail.",
  "Fast, clean, and works without a live model.",
];
export const MONTAGE_SAY = "Why it stands out. AI that proposes and people approve. Denials prevented before submission. One workflow from chart to scan to lab to billing. Plans in the patient's language. Roles and an audit trail. Fast, clean, and it works without a live model.";
export const INTRO_SAY = "A dentist's day, without the busywork.";
export const OUTRO_SAY = "Independent concept project, not affiliated with SprintRay.";

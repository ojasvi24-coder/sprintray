# VISION.md

> Concept prototype built for the SprintRay engineering challenge. Not an official SprintRay product. Demo data, not for clinical use.

## Thesis
**SprintRay Practice: the PMS where the chart, the schedule and the printer are one system.**
A treatment plan item (crown, night guard, surgical guide, retainer) becomes a live case that moves scan, design, print, wash, cure, QC, deliver, bill. The schedule, claim and resin inventory update from case state, not from retyping.

**Why this and not a generic PMS.** Per SprintRay's own pages, Workspace (Cloud Drive, Design Suite, Print Setup) covers file and print production, and I found no public SprintRay PMS (RECON.md; absence of evidence, not proof). In chairside dentistry, appointment length, operatory use and billing depend on how long design, print and cure take. Today those live in separate tools, so someone re-enters the same case three times. That seam is where SprintRay's hardware is most differentiated, so a PMS native to it is a defensible reason for practices to stay in the ecosystem.

**Alternatives rejected** (details in DECISIONS.md): a full Open Dental clone (huge, undifferentiated); AI scribe only (crowded, no hardware tie); a lab-side case tracker (misses chairside same-day, SprintRay's pitch).

**Challenge to the thesis.** Risk: practices already own a PMS and will not switch for a feature. Mitigation in the pitch: the case engine ships first as an add-on that syncs to existing PMSs through the claims and scheduling adapters; the full PMS is the long-run form. The prototype shows the full form because that is where the integration insight is visible.

## Personas and jobs
- **Dr. Priya Raman, dentist, chairside.** Chart, decide, delegate. Job: "Get a crown from decision to seated without leaving the chair view or typing a code."
- **Sam Okafor, front desk.** Job: "Know at 9:00 which same-day cases are at risk and move patients before anyone is waiting."
- **Dana Whitfield, lab/print tech (assistant).** Job: "See what to print next, in what batch, and what is done, from a tablet with gloves on."

## Scope and non-goals
See SCOPE.md for tiers, the hero flow and the cut list. Non-goals: clinical decision-making by AI, real PHI, real SprintRay APIs, payments, patient portal.

## Honesty statement
Simulated: printer events, scan arrival, AI design, insurance estimates. AI features call the Anthropic API when a key is present, with a mock fallback, and are always labeled as demo output.

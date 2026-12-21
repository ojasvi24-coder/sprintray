# Third-party notices: projects studied for ideas

Checked on 2026-12-19 against each repository's GitHub page, README and LICENSE file. **No code, text, branding, logos or screenshots were copied from any of them.** Ideas were re-implemented in this project's own structure. Package dependencies are listed separately in THIRD_PARTY_LICENSES.md.

| Repository | Exists | License (as found) | Use here |
|---|---|---|---|
| dentalpin/dentalpin | yes | Business Source License 1.1 (licensor Dentared Odontology Services S.L.; change license Apache-2.0 after four years). Its Additional Use Grant bars use in a commercial SaaS for dental clinic management. | Reference only. A practice management product falls close to that restriction, so no code was adapted. Ideas re-implemented from its README: a Copilot that reads freely but asks before writing, guided playbooks (daily briefing), and role-checked tools. |
| MukundaKatta/Oradent | yes | MIT | Reference only. Read the README. Nothing adapted. |
| clawnify/OpenDentist | yes | MIT | Reference only. Ideas from the README: appointments color-coded by treatment type, a live "now" line, patient overview with medical-alert badges. Our implementations are our own code. |
| sanjibani/open-dental-mcp | yes | MIT | Reference only. Pattern ideas from the README (pre-visit brief, recall review). It talks to an Open Dental server; this project does not connect to one. |
| mohitagw15856/pm-claude-skills | yes | MIT | Skipped. General product-management skills, not relevant to a dental practice system. |
| Tuminha/dental-ai-skills | yes | MIT | Skipped. Research-evidence review skills, not a practice-management feature. |
| OpenDental/opendental | yes | GPL-2.0 | Reference only, by name. No code read or copied. No live connection. |

Rules kept: no ADA CDT code text is embedded (the app keeps its own SR codes, decision 31); no Open Dental branding; synthetic patients only. If any code is adapted from an MIT or Apache project later, it must be listed here with the repository, license and what was reused.

## Services and APIs used by the AI features (added 2026-12-21)

| Item | Use | Terms |
|---|---|---|
| Anthropic Messages API (model set by COPILOT_MODEL, default claude-sonnet-5-5) | Optional. Server side only, used when ANTHROPIC_API_KEY is set, for the Copilot and short drafts such as recall texts. Fictional demo data only. | Anthropic commercial terms. No key means no calls. |
| Web Speech API (browser built in) | Optional dictation in the note drafter and read aloud on the briefing. Runs in the browser. Some browsers send audio to their vendor's speech service. | Browser vendor terms. Both are off until a person clicks. |

No new npm packages were added for these features.

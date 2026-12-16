# RECON.md (Phase 0)

Run date: 2026-12-15. All repos shallow-cloned into `/recon/<name>` (gitignored), tested on Windows 11, Node 24.14.1. Logs: `recon/_logs/`.

## 1. What SprintRay already ships (verified on sprintray.com, 2026-12-15)

| Fact | Source |
|---|---|
| **SprintRay Workspace** = Cloud Drive (file storage), Design Suite (AI + on-demand designers), Print Setup (cloud print prep). It is a production-flow product, not a practice manager. | https://sprintray.com/software/ |
| Print Setup: Auto Detect / Orient / Support / Layout, Model Builder, mesh error fixing. "16+ validated printing workflows." | same |
| Scan/design integrations: iTero, 3Shape, Dexis, Medit, Allied Star, exocad. Support articles exist for Dexis and Bite Finder links. | same; https://support.sprintray.com/en_US/3rd-party-integration/using-the-dexis-integration |
| Product line has moved past the brief: Foundation intraoral scanner, NanoPrint, NanoWash (6 min wash and dry), NanoCure, Midas (chairside definitive crowns, "Digital Press Stereolithography"), Pro 2. | https://sprintray.com (homepage) |
| Workflow list on Print Setup page includes sports guard, partial base, veneers, smile try-in, indirect bonding tray, implant crown. Wider than the brief's list. | https://sprintray.com/software/ |
| Design tokens (scraped, confidence ~0.85 on colors): primary #CC0033, accent/link #FD0301, bg #000000, input bg #141414, secondary button #303132, Roboto, 4px base, 4-5px radius. Matches the brief. | homepage branding scrape |

**Public API or integration docs: none found.** Searches of sprintray.com and support.sprintray.com found only end-user integration guides. Treat any PrintOS or Cloud API as unavailable; the printer layer must be a labeled simulator.

**PMS gap: not found, with a caveat.** I found no SprintRay practice management product or PMS integration page. Absence from search is not proof. Integrations seen are all scan/design side (Dexis is imaging software, not a PMS). Phrase in the pitch as "I found no public SprintRay PMS", not "SprintRay has none".

Not yet verified (open items): the Pro 2 page claims from your brief (35 um, 385 nm, 3x/4x), PrintOS specifics, Duo Kit RFID. Re-check before they appear in the pitch, and cite "per SprintRay". The brief's "ProWash S" naming differs from the current NanoWash.

## 2. Code recon

Test = install, build/typecheck, test suite, on this machine.

| Repo | What | License | Stars / last commit | Working state | Decision |
|---|---|---|---|---|---|
| ZoliQua/React-Advanced-Odontogram | React+TS odontogram, perio chart, FHIR value sets, i18n, FDI | MIT | 100 / 2026-12-15 | **Yes.** `npm ci` ok, `tsc -b` ok, `vite build` ok, vitest 2559 pass, 2 fail, 2 skip. The 2 failures are byte-digest "geometry freshness" guards (message says rerun a python generator); likely CRLF on Windows, not confirmed. | **Use as dependency.** Biggest single time saver for Phase 3.3. Verify adult+primary teeth and the license of its bundled SVG artwork before shipping. |
| ZoliQua/Dental-CAD-Designer | three.js crown/inlay design web app | Apache-2.0 | 17 / 2026-11-20 | **Partial.** Install ok. Server test setup fails on Windows (`spawnSync npx ENOENT` in vitest global setup). Engine needs Node >=23.6. Client not run. | **Study only** for the three.js dental mesh viewer patterns. Write our own viewer. |
| clawnify/OpenDentist | small PMS (agenda, patients) on Cloudflare D1 | MIT | 28 / 2026-12-08 | **No.** `pnpm install` fails: "packages field missing or empty" (it is built for the Clawnify platform). Not run further. | **Study only** (data model). Low value. |
| cosyte/x12 | TS X12 parser/serializer, 837/835/270/271 | MIT | 5 / 2026-11-30 | **Yes with caveat.** Needs Node >=24.15 (have 24.14.1; ran with engine check off). 7087 pass, 4 fail, 10 skip. Failures are in a changelog-script test, not the parser. Very young repo (5 stars). | **Adapt**: use for generating/validating a mock 837D payload. Pin version, keep our own thin wrapper. |
| owgreen-dev/x12sdk | Python HIPAA X12 incl. 837D | Apache-2.0 | 6 / 2026-12-15 | **No (env).** pip install failed on SSL cert verify error on this machine. Not a repo fault, but untested. | **Reject** (we are TS). Reference for 837D field layout only. |
| fullcalendar/fullcalendar | calendar, drag/drop, resource views | MIT (core) | 20.8k / 2026-11-12 | Not run (mature, large monorepo). Resource timeline views are premium (paid license), not MIT. | **Use as dependency** for week/day only if its free resource-day view is enough; else build a custom operatory grid (likely, since operatory columns need a resource view). Decide in Phase 1. |
| mrdoob/three.js | 3D, STLLoader/PLYLoader | MIT | 121k / 2026-12-15 | Not run (industry standard). | **Use as dependency.** |
| cornerstonejs/cornerstone3D, OHIF/Viewers | DICOM/radiograph viewers | MIT | 1.2k, 4.4k | Not run. Heavy. Our data is PNG/JPEG panoramics, so DICOM tooling is overkill. | **Reject for now**; simple canvas viewer with window/level and zoom. |
| synthetichealth/synthea | synthetic patient generator | Apache-2.0 | 3.5k / 2026-11-25 | Not run. Needs Java; medical (not dental) history. | **Adapt output only if time allows**; default is Faker plus a hand-written medical history generator. Cut candidate. |
| openemr/openemr | EHR | GPL-3.0 | 5.7k | Not run. | **Study only** (copyleft). |
| opendental/opendental | dental PMS | GPL-2.0 per GitHub API | 70 / 2025-04-01 | Not run. Windows/.NET desktop. | **Study only** (copyleft). Best reference for what a dental PMS must contain. |
| medplum/medplum | FHIR platform | Apache-2.0 | 2.9k / active | Not run. Huge; would dominate the build. | **Reject** as dependency. Borrow FHIR resource shapes only. |
| openmrs-core, Bahmni | hospital EMR | GitHub shows NOASSERTION | n/a | Not run. | **Reject.** Wrong domain, license unclear. |
| DinoDent (GPL-3), openmolar, medkey, dentned (no license) | other PMSs | GPL / none | | Not run. | **Study only / reject** (copyleft or unlicensed). |
| Dental AI (dentascribe, DentaVision, clinical-nlp) | AI scribe / treatment plan demos | none stated | 1 star each | Not run. | **Reject**: no license means no reuse. Idea reference only. |

Not tested: I did not run the large EHR monorepos (OpenEMR, Medplum, OpenMRS, Bahmni, Open Dental). Reason: copyleft, wrong stack, or too large, so they would not be reused anyway. This is stated, not hidden.

## 3. What this means
- Reusable and working: odontogram, three.js, X12 parser (with pinning), FullCalendar core.
- There is no usable open-source dental workflow engine. The differentiator is ours to build.

## Additional dental PMS references (2026-12-16)
Shallow-cloned into `/recon/<name>` (gitignored). Only license files and READMEs were skimmed; nothing was installed or run.

| Repo | What | License (from the clone) | Last commit | Use |
|---|---|---|---|---|
| abinauv/dental-erp | Next.js + Prisma dental management: charting, appointments, billing, patient portal | MIT | 2026-12-06 | Closest stack to ours. Code may be reused with the MIT notice |
| dentalpin/dentalpin | Patients, odontogram, scheduling, treatment plans, billing | BSL 1.1 (source-available, restricts commercial SaaS) | 2026-12-16 | Study only |
| alexcorvi/apexo | Dental clinic manager, web/desktop | MIT | 2022-08-09 | Workflow reference; old |
| biomathcode/react-odontogram | SVG odontogram component | No LICENSE file seen at repo root; check before reuse | 2026-09-09 | Compare with React-Advanced-Odontogram |
| Ahmad-Tayh2/smiluster | React + Node practice management | README shows an MIT badge, but no LICENSE file at repo root | 2025-11-29 | Study only |
| rowinggolfer/openmolar1 | Long-running dental PMS in Python | GPL-3+ | 2017-02-16 | Study only (copyleft) |

### Practice management systems added (2026-12-16)
Shallow clones, not built or run. All copyleft: study only, no code copied into this project.

| Repo | What | License | Last commit |
|---|---|---|---|
| OpenDental/opendental (branch 24_3, newest numbered branch) | Established Windows/.NET dental PMS; feature reference for scheduling, billing, claims | GPL-2.0 | 2025-04-01 |
| davidegironi/dentned | C# PMS: patients, treatments, appointments, reports, billing | GPL-3.0 | 2026-11-06 |
| thefinalcutbg/DinoDent | C++ PMS built for Bulgarian dentists | GPL-3.0 | 2026-12-16 |
| rowinggolfer/openmolar2 | Rewrite of openmolar; its README calls it experimental | GPL-3.0 | 2016-04-04 |

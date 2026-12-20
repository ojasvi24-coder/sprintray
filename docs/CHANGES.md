# Changes

## Postgres backend, 2026-12-16 (branch `backend/postgres`)
- SQLite and Drizzle replaced by Postgres 17 and Prisma. This is a new database, not a migration of the old one: data in `data/practice.db` is not carried over. The SQLite version stays on `upgrade/p0`.
- HMAC demo cookie replaced by Auth.js with bcrypt. Roles are now DENTIST, HYGIENIST, FRONT_DESK, LAB_TECH and ADMIN (was manager).
- Data layer moved to `src/server`, permissions to `src/lib/permissions.ts`.
- `/audit` moved to `/admin/audit`. Record ids are cuids (old `pt_01` style links no longer work).
- Lab techs can no longer open patient or schedule pages.
- Removing a condition or plan item is now a soft delete.
- The `rescheduled` appointment status is gone; `confirmed` is new.

## P0 upgrade, 2026-12-16 (branch `upgrade/p0`, SQLite)

## Migrations (all additive)
| File | Adds |
|---|---|
| `drizzle/0001_upgrade_p0.sql` | `benefit_snapshots`, `claim_attachments`, `procedure_history`, `clinical_notes`, `recalls`; `claims.date_of_service`, `submitted_at`, `appeal_draft` |
| `drizzle/0002_audit_immutable.sql` | Triggers that block update and delete on `audit_log`; four indexes |
| `drizzle/0003_claim_shield.sql` | `claim_lines.surfaces`; `ai_actions.input`, `prompt_version`, `decided_at` |

Apply to an existing database with `npm run db:migrate`. `npm run db:setup` rebuilds and reseeds from scratch, which erases local demo data.

## Features
| Feature | Main files |
|---|---|
| Theme switch, shared UI, skeletons | `components/ui.tsx`, `ThemeToggle.tsx`, `app/(app)/loading.tsx`, `error.tsx` |
| Command palette, shortcut sheet | `components/CommandPalette.tsx`, `Shortcuts.tsx`, `data/search.ts`, `domain/nav.ts` |
| Demo eligibility | `adapters/eligibility.ts`, `data/eligibility.ts`, `api/v1/cron/eligibility` |
| Live estimate | `domain/estimate.ts`, `domain/planRules.ts`, `data/chart.ts` |
| Claim Shield and claims | `domain/claimRules.ts`, `domain/rules/claim-rules.json`, `data/claims.ts`, `app/(app)/claims`, `adapters/clearinghouse.ts`, `adapters/llm.ts` |
| Today Board | `data/today.ts`, `components/TodayBoard.tsx`, `RoleHome.tsx` |
| Security | `auth/token.ts`, `proxy.ts`, `next.config.ts`, `app/(app)/audit` |
| Demo scenarios | `db/seedDemo.ts` |

## Behavior changes to existing features
- The case step "Submit claim" now runs Claim Shield. A claim with a blocking problem stays unsent and the case stays at delivered.
- Plan estimates share one annual maximum and deductible across the plan. Earlier, each item was estimated on its own.
- Sessions end after 30 idle minutes (`IDLE_MINUTES`), 12 hours at most.
- The audit log no longer stores search text.
- The demo CDT table gained SR-202 (number not checked against a licensed CDT, like the others).

## Competition pass (dentist workflow and polish)
- **Bug fixes:** service, due and recall dates use the practice time zone; notes cannot be signed with an empty or placeholder section and percussion, palpation and similar findings sort into Objective; signed notes show on the patient page; Claim Shield depends on payer type and warns at plan acceptance and delivery; repeated reads inside 2 seconds are one audit event; the demo role switcher is built from the practice's providers; booking returns to the booked day, defaults the length by visit type and can link a plan item; the empty patient list no longer quotes an empty filter.
- **Dentist features:** patient phone, email, address and guardian with a medical alert banner; Universal numbering by default with an FDI toggle; tooth surfaces and a note per finding; a perio chart; plan phases and "patient declined"; a patient ledger, payments, insurance posting, a printable statement; a week view, a visit status flow and a recall list; a read-only fee schedule.
- **Design:** an animated hero and empty states, tooth shapes on the chart, a lab board whose cards slide between stages with a progress bar and a delivered celebration, a first-visit product tour (replay from the account menu), reduced-motion support throughout.
- **Live-ready:** `npm run start:demo`, Reset demo data for managers, environment variable table, an end-to-end walkthrough test.
- **Migrations:** `visit_plan_link`, `contact_and_findings`, `perio_chart`.

## Final polish pass
- Insights queries run as SQL aggregations (about 1.7 s down to about 0.3 s in a production build); index on ledger kind and date.
- Seed gives Medicare and dual eligibility only to people 65 and older. Accepted lab items always have a case (a seed backfill and a heal on chart load).
- Signed notes keep every line: consent and agreement go to Plan; unsorted lines must be assigned before signing.
- One tooth numbering setting (cookie) drives chart, plan, booking, claims, cases and notes. One claim status model for the dashboard and Claims. Friendly dates in the practice time zone.
- Booking keeps the form on error, names the conflicting visit, offers the next free slot, defaults the provider by visit type, opens on a working day.
- Week view is a time grid with colour-coded cards and week-level counts.
- Allergy, condition and medication chips with add and remove; clearer insurance wording and a $0 explanation; five second toasts.
- Hero headers and glass empty states on Cases, Schedule, Patients, Insights, Claims; light theme tuned. Tooth chart and Insights no longer scroll the page sideways on a phone.
- CDT codes: not shipped (the ADA licenses them); see decision 31.

## Crimson palette
- Accent moved from indigo to crimson through tokens only (`src/design/tokens.ts`, mirrored in `globals.css`). Neutrals are warm. Errors are a separate red-orange and always carry an icon and a label. Tests guard hue, AA contrast and leftover indigo (`src/design/tokens.test.ts`).

## Ten out of ten pass
- **Role switching:** the account menu now calls the switch from a click handler. The old form sat inside a menu portal that unmounted before it could submit. The deeper cause was the proxy: it reissued the session cookie on every request, so a late router prefetch from the old session could write the old cookie back over the new one. Only real page loads renew the cookie now, and a small activity ping keeps the idle timeout honest in one open tab. Background requests only read it.
- **Chart:** full-width upper and lower arch, all 32 teeth with no sideways scroll from 1024px up; header, numbering toggle and legend stack. At phone width each arch is two rows of eight with 44px targets.
- **Booking:** provider defaults to the signed-in dentist or hygienist, chair to that provider's usual chair. The form no longer resets after a refused booking (React reset the selects to their first option, which is why Length showed 15). A cleaning linked to a crown item is flagged and refused. Holidays show "Closed, name".
- **Next free slot:** the earliest start that fits the visit for that provider and chair, never before opening or now. Tested.
- **Allergy safety:** a note that mentions an allergy (saved, or being typed or drafted) offers "Add penicillin to the allergy list?". The panel says "Not confirmed" instead of "No known allergies" while a note records one. Button reads "Add allergy".
- **Claim dates:** service dates use the practice zone everywhere; a test covers 9:14 PM Pacific on list and claim.
- **Sidebar:** its own icon per item, and fixed in place (a sticky one was pushed up by the footer at the end of a page).
- **Week view:** cards show patient and time; details on hover or focus; three or more overlapping visits collapse into one summary card.
- **Cases:** a summary strip lists all eleven stages with counts, empty ones included; the board wraps instead of scrolling sideways.
- **Notifications:** badge clears once read, caps at 9+.
- **Start here:** a live checklist read from the audit log with a progress ring and a manager-only Reset demo data. **Today briefing** on every dashboard.
- **States and motion:** designed error and not-found screens; all animation honors reduced motion. Seeded practice is now marked onboarded, so the manager login opens the dashboard and not the setup wizard.

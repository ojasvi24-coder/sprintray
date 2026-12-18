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

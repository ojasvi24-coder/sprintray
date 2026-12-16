# Plan

Upgrade of the existing prototype, started 2026-12-16. The goal is a PMS where front desk, clinician and owner each get a fast, calm, AI-assisted workspace. Challenge deadline: 2026-12-21 (SCOPE.md).

This plan supersedes the cut list in SCOPE.md for items it brings back (payments, patient-facing plan, multi-location). They stay P1 or P2.

## Audit before the upgrade

| Area | State then | State now |
|---|---|---|
| Patients, family linking | Partial, no family | Unchanged |
| Appointment book | Partial, move only | Partial, adds insurance badges |
| Charting | Partial, no perio or surfaces | Unchanged |
| Procedures and CDT | Partial, 18 codes | Partial, 19 codes |
| Treatment plans | Partial, one phase | Partial, plan-wide estimate |
| Ledger and payments | Table only | Balances on Today, no ledger screen |
| Insurance and claims | Policy and draft claim | Demo eligibility, Claim Shield, claims screens |
| Recall | Missing | Partial, overdue list |
| Reports | Missing | Missing |
| Users and roles | Demo login | Demo login, idle timeout |
| Audit log | Written only | Append only, manager screen |
| Messaging | Missing | Missing |

## P0: built

Design tokens and theme, command palette and shortcuts, Today Board, demo eligibility, live estimate, Claim Shield, audit and session hardening. Details in [CHANGES.md](CHANGES.md).

Still open inside P0:
- Token refactor covers the new screens; the older schedule, chart and case screens keep their own classes.
- Nothing schedules the 48 hour eligibility run. `POST /api/v1/cron/eligibility` exists and needs an external scheduler.
- Schedule render time (target under 200 ms) has not been measured.

## P1, in order

1. Ambient Notes. Extends `adapters/llm.ts` (add `SpeechToText`), `clinical_notes`, `ai_actions`. Approval by the dentist only.
2. Patient-friendly plan page. Reuses `domain/estimate.ts`. Needs a signed, expiring share token and a security review before it is reachable without login.
3. Owner Dashboard. New `data/reports.ts`: production, collections, AR aging, case acceptance. Needs ledger payment entry first.
4. Smart Schedule. Needs appointment creation, which does not exist yet.
5. Migration Wizard. CSV import with dry run and rollback, full export.

## P2

Imaging overlay, multi-location scoping (`practice_id` is already on the main tables), texting, forms, e-sign, payment links.

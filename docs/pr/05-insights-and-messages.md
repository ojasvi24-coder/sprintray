# PR 5: insights, ask your data, no-show risk, messages

**Built:** Insights page with six fixed metrics (production, collections, no-show rate, case turnaround, printer use, open balances), "ask your data" that maps a question to one of those metrics by keyword (no model-written SQL), rules-based no-show list with reasons, Messages page with templates and simulated sends recorded in the audit log, new `insights.read` permission.

**Verified:** unit tests for the matcher (including an injection string) and the risk rules, `e2e/golden.spec.ts` (insights question, refusal, audit row, simulated send, lab tech 403).

**Not built:** claims scrubber extension and AI denial-appeal draft beyond the existing Claim Shield and template appeal; schedule gap-filling lives in the copilot tool, not a separate screen. Charts are plain CSS bars (not measured with Lighthouse).

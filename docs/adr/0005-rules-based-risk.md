# ADR 0005: no-show risk is rules, not a trained model

**Decision.** The score on the Insights page is a short list of visible rules with hand-set weights (`src/modules/insights/risk.ts`), and each score lists its reasons.

**Why.** No public appointment dataset was verified for license, consent basis and open access, and a model trained on another practice's data would be a poor guess here. Rules can be explained at the front desk.

**Consequence.** The screen is labeled "Rules-based estimate". Weights have not been validated against outcomes.

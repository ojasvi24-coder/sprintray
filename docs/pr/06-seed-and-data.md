# PR 6: seed growth and data audit

**Built:** about 200 patients (30 from the Synthea sample, the rest generated in `src/server/seedGenerated.ts`), 12 months of visits, matching ledger, extra recalls and plans. Synthea re-verified. DATASETS.md has a Phase 3 section with pass, fail and not-evaluated entries.

**Not done:** candidate sources beyond those listed (no-show data, price files, drug lists) were not opened, so none are used. No new checksummed import scripts: nothing new is imported.

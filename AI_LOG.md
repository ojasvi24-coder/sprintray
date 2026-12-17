# AI_LOG.md

How AI was used to build this. Entries: prompt, what the AI produced, what I changed or rejected, why.

| # | Prompt (summary) | AI produced | Changed / rejected | Why |
|---|---|---|---|---|
| 1 | Phase 0 recon of OSS dental and PMS repos | Candidate list, shallow clones, install/test runs, RECON.md | Marked 4 of 14 repos "not tested" instead of implying coverage; rejected unlicensed AI-scribe repos | Honest evidence over a long table |
| 2 | Verify dataset licenses | Pulled license fields from Zenodo/Figshare APIs | Overrode the Uribe catalogue where it disagreed with the primary source (DENTEX); rejected NC and ND sets | Primary source beats a stale secondary summary |
| 3 | State machine for case workflow | First version had two exits from QC | Unit test failed; fixed so DELIVERED is the single exit | The test caught a modeling bug |
| 4 | Contrast check of palette | Computed ratios | Found brand red on black is 3.62:1 (my earlier assumption about the link color was wrong, #FD0301 passes) | Measured instead of assumed |
| 5 | Data sourcing: use public data | Proposed Synthea sample for identity, DENTEX and AlphaDent for imagery | Kept "no real patient data" rule; dropped SSN/passport/license fields; renamed images (AlphaDent filenames encode sex and age); cropped panoramic edges | Privacy: filenames and corner text can identify |
| 6 | Seed integrity | Generated seed with random providers per slot | Test found provider double-booking; one provider per operatory | Data must satisfy the app's own conflict rules |
| 7 | Auth | Signed cookie sessions, permission map | Server refuses to start without SESSION_SECRET in production | Fail closed |
| 8 | Mesh dataset search | Search surfaced ProsthoObjects3D; read license from the Zenodo API, not the page summary | Verified CC BY 4.0 and md5; first ingest overwrote real scans with macOS `__MACOSX` stub files (220 bytes) and I only noticed from the face counts, so I filtered them; rendered meshes to check they were real arches | Check outputs by looking at them | Later reversed: the scans were from real patients with no stated consent, so they were removed and replaced with meshes generated in code (DECISIONS 18) |
| 9 | CDT table and estimator | Wrote 18-code table, estimator, 11 tests | Seed now calls the same estimator; tests assert insurance plus patient equals fee in integer cents | One source of truth for money logic |
| 10 | Schedule drag | Wrote pointer drag, optimistic move, server conflict check | Browser test showed the drop never reached the server: pointerup read stale state before React re-rendered. Fixed with a ref, then re-tested: move and undo both audited | A real browser run found what types and unit tests could not |
| 11 | Lint and tests | Wrote UI, then ran eslint | 13 errors (setState in effects, location.href, impure Date.now in render); fixed properly, no suppressions. Full test run failed once on a 10s seed hook timeout under load, raised to 60s after confirming the cause | Did not call it done with lint red |

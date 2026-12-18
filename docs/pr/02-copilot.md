# PR 2: staff copilot

**Built:** docked panel and palette entry, streaming replies, ten Zod-typed tools with role checks, proposals that need approval, redaction before any provider, BM25 retriever over `docs/kb`, guardrails (emergency, injection, diagnosis), mock provider, live Anthropic provider (key from env), audit rows with agent as actor and approver in detail.

**Verified:** 25 scenario eval plus approval and audit tests (31 tests, `docs/research/copilot-eval.md`), 3 Playwright tests including axe.

**Not verified:** the live provider has never run (no key). The mock is a keyword router, so it demonstrates the safety design, not model quality.

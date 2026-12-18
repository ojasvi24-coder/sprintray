# Contributing

## Run the checks
```bash
npm run typecheck && npm run lint
npm test                      # Vitest, uses a separate practice_test database
npm run test:e2e              # Playwright, builds the app and uses port 3210 (set CI=true to skip the build)
```

## Rules for this repo
- Synthetic data only. Never add a real person's name, phone, email, address, insurance id or birth date. Generate it.
- A data source ships only after its official page shows a license that allows use, a consent or de-identification basis, and open access. Record it in `DATASETS.md` first.
- Copy code only from MIT, Apache or BSD projects, and add them to `THIRD_PARTY_LICENSES.md` and `NOTICE`. No GPL or source-available code.
- No real company logos, colors, copy or screenshots. No claim of HIPAA, SOC 2 or clinical validity.
- Mocked things say "Demo mode" in the UI and are listed in the README.
- No em dashes in code comments, UI text or docs.

## Adding a feature
1. Put it in `src/modules/<name>` (server code takes the acting user, checks a permission, validates with Zod, writes an audit row).
2. Add its permission to `src/lib/permissions.ts` and its route to `ROUTE_PERMISSIONS` if it is a page.
3. If it uses AI: add a deterministic mock, a feature flag, an "AI draft" chip, and a human approval step before any record changes.
4. Add Vitest tests, and a Playwright step if it is on the golden path (`docs/demo-script.md`).
5. Run axe on the new page (see `e2e/shell.spec.ts`).

# Lighthouse results (measured 2026-12-17)

Tool: Lighthouse via `npx lighthouse`, installed Chrome, headless. Production build (`next build` and `next start`) on the Playwright test database (a 30-patient seed, before the seed grew to about 200). Signed-in pages were measured by passing the demo front-desk session cookie. Run on a laptop under other load, so treat small differences as noise.

| Page | Preset | Performance | Accessibility | LCP | TBT |
|---|---|---|---|---|---|
| /login | desktop | 99 | 100 | 0.3 s | 100 ms |
| /about | desktop | 98 | 100 | 0.4 s | 130 ms |
| /front-desk (dashboard) | desktop | 99 to 100 (two runs) | 100 | 0.8 to 0.9 s | 20 to 30 ms |
| /patients | desktop | 100 | 100 | 0.3 s | 20 ms |
| /cases | desktop | 100 | 100 | 0.2 s | 10 ms |
| /front-desk (dashboard) | mobile (simulated slow phone, 4x CPU) | **78** (two runs) | 100 | 0.6 to 0.7 s | 910 to 960 ms |

## Honest reading
- The target was 90 or more for performance and accessibility on the main pages. Accessibility met it everywhere measured. Desktop performance met it.
- **Mobile performance on the dashboard misses the target (78).** The cause is total blocking time under 4x CPU throttling: one framework chunk costs about 2.4 s of scripting in the throttled run. Deferring the chart library with a dynamic import did not change the mobile score. I did not find the fix yet.
- Not measured: the schedule, claims, case detail and chart pages, and the mobile preset on pages other than the dashboard.
- The axe checks in `e2e/shell.spec.ts` are separate from Lighthouse and cover patients, schedule, cases, claims, About and Credits in both themes.

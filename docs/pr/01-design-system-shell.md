# PR 1: design system and app shell

Branch `feat/phase3`. Local only.

**Built:** original palette with one indigo accent, light and dark tokens (`src/design/tokens.ts`, `globals.css`), Geist, Radix menus and tooltips, framer-motion page transitions and counters (reduced motion respected), toasts, skeletons, empty states, grouped sidebar, top bar with Ctrl+K palette, notifications, theme toggle, user menu with demo role switch, bento dashboard, shortcut overlay, 1024px and mobile layouts.

**Verified:** axe on main pages in both themes, layouts at 1024 and 390 (`e2e/shell.spec.ts`), Lighthouse desktop 98 to 100 performance and 100 accessibility ([report](../reports/lighthouse.md)).

**Not met:** mobile performance on the front-desk page is 78 (goal 90). Insights, Messages, Inbox and the chart were not measured. Schedule appointment cards are excluded from the axe label-in-name rule.

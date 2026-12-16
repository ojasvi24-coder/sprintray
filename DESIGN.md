# DESIGN.md

Inspiration: sprintray.com (observed 2026-12-15; colors scraped at about 85 percent confidence). No SprintRay logos, photos or renders are used. Icons are Lucide.

## Observed vs decided
| Observed on sprintray.com | Decided by me |
|---|---|
| Black background, #141414 raised, #303132 secondary buttons, white text | Dark first; elevation scale #000, #0B0B0B, #141414, #1E1F20, #303132 |
| Primary #CC0033, accent/link #FD0301 | Red only for primary action and errors/critical. Measured (scripts/contrast.cjs): #CC0033 on black is 3.62:1, so it is never used for small text, only for button fills (white on #CC0033 is 5.81:1) and large text. #FD0301 on black is 5.19:1, so the observed link color passes AA and is kept |
| Roboto, 16px body, 32px section headings | Type scale 12/14/16/20/24/32; tabular numbers for times and money |
| 4px base unit, 4-5px radius, no shadows | Same; 44px minimum targets |
| Short benefit-led copy | Same voice: "Crown ready by 11:42" not "Case status updated" |
| Not observed | Status language: in progress = cool blue (#4DA3FF), done = green (#2FBF71), warning = amber (#F2A93B), error = red (#CC0033). Always color plus icon plus label |

## Tokens
Single file `src/design/tokens.ts` (also emitted as CSS variables). Dark default, light mode by `data-theme`. Components use tokens only; a lint check bans raw hex in components.

## Component rules
Flat surfaces, 1px border #303132, 150-250 ms ease-out transitions, reduced motion respected. Primary button red, secondary dark gray, one primary per screen. Skeletons for loading. Empty states always offer an action.

## Screens
Role homes (dentist, front desk, lab), patient chart, schedule, treatment plan, case page with pipeline and 3D viewer, print queue, inventory, command palette, image credits, data and privacy. Screenshots in `docs/screens/`.

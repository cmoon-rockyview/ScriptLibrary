# Plan: left-panel-theme-color

## Feature Summary
Replace the hardcoded `bg-slate-100/90` on the left panel with `bg-accent-100/90` so it follows the active theme and reads one shade darker than the right panel (`bg-accent-50/90`).

## Color relationship
| Panel | Light mode | Dark mode |
|-------|-----------|-----------|
| Right | `bg-accent-50/90`  | `dark:bg-accent-950/40` |
| Left  | `bg-accent-100/90` | `dark:bg-accent-950/60` |

`accent-100` is one stop darker than `accent-50` on the same scale → left always appears slightly deeper than right regardless of which theme is active.

## Affected Files
- `components/ScriptList.tsx` — replace `bg-slate-100/90 dark:bg-slate-900/70` on `<aside>`

## Acceptance Criteria
- [ ] Left panel uses `bg-accent-100/90`
- [ ] Left panel is visibly darker than right panel on all themes
- [ ] Dark mode left panel uses `dark:bg-accent-950/60`

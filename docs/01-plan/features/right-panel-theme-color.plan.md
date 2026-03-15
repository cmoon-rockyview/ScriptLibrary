# Plan: right-panel-theme-color

## Feature Summary
Replace the hardcoded `bg-blue-50` on the right panel with `bg-accent-50`, so the panel's tint automatically follows the active color theme (Violet, Ocean, Forest, Sunset, Rose, Indigo).

## Requirements
- Right panel uses `bg-accent-50/90` — the lightest shade of the current accent scale
- Switching themes in the ThemePicker instantly updates the panel tint
- Left panel remains `bg-slate-100/90` (neutral, intentionally theme-neutral)

## Affected Files
- `components/ScriptList.tsx` — replace `bg-blue-50/90` with `bg-accent-50/90`

## Acceptance Criteria
- [ ] Right panel background is `bg-accent-50/90`
- [ ] Switching theme changes the panel color accordingly
- [ ] Dark mode counterpart updated from `dark:bg-slate-700/60` to `dark:bg-accent-950/40`

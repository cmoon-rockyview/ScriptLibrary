# Plan: right-panel-color

## Feature Summary
Replace the white background on the right panel with a soft blue tint so it is visually distinct from both the left panel (slate-grey) and the page background.

## Requirements
- Right panel: `bg-blue-50/90` light mode, `dark:bg-slate-700/60` dark mode
- Left panel unchanged (`bg-slate-100/90 dark:bg-slate-900/70`)

## Affected Files
- `components/ScriptList.tsx` — update right panel background classes

## Acceptance Criteria
- [ ] Right panel background is soft blue (not white)
- [ ] Left panel unchanged
- [ ] Dark mode looks good

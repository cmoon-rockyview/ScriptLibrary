# Design: right-panel-theme-color

## Change
Single class swap on the right panel `<div>` in `ScriptList.tsx`.

| | Before | After |
|-|--------|-------|
| Light | `bg-blue-50/90` | `bg-accent-50/90` |
| Dark | `dark:bg-slate-700/60` | `dark:bg-accent-950/40` |

`accent-50` is the lightest stop of the CSS-variable-backed `accent` scale defined in `tailwind.config.ts`.
It resolves to the correct hue for whichever theme is active (Violet → light purple, Ocean → light blue, etc.).
`accent-950/40` gives a very subtle deep tint in dark mode without being too heavy.

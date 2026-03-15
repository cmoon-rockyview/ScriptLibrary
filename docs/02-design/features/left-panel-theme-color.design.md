# Design: left-panel-theme-color

## Change
Single class swap on the `<aside>` in `ScriptList.tsx`.

| | Before | After |
|-|--------|-------|
| Light | `bg-slate-100/90` | `bg-accent-100/90` |
| Dark  | `dark:bg-slate-900/70` | `dark:bg-accent-950/60` |

`accent-100` is one step above `accent-50` (right panel) on the same CSS-variable scale — guarantees left is always slightly deeper than right on every theme without hardcoding any color.
In dark mode the same `accent-950` base is used as the right panel but at `60%` opacity vs `40%`, making the left panel appear measurably darker.

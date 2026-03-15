# Design: left-panel-subtle-darker

## Change
`<aside>` in `ScriptList.tsx`:

| | Before | After |
|-|--------|-------|
| Light | `bg-accent-100/90` | `bg-accent-100/50` |
| Dark  | `dark:bg-accent-950/60` | `dark:bg-accent-950/50` |

Halving the light-mode opacity (90%→50%) closes the visual gap between the two panels to a subtle difference. The dark mode opacity is also brought closer to the right panel's `40%` by using `50%`.

# Plan: left-panel-subtle-darker

## Problem
`bg-accent-100/90` on the left panel is noticeably darker than `bg-accent-50/90` on the right because the shade jump (50→100) is large at high opacity.

## Solution
Keep `accent-100` as the base (slightly deeper hue) but reduce opacity to ~50% so it blends more with the page background, producing only a subtle difference vs the right panel's `accent-50/90`.

## Color relationship
| Panel | Class | Visual effect |
|-------|-------|---------------|
| Right | `bg-accent-50/90`  | Light accent tint |
| Left  | `bg-accent-100/50` | Just slightly deeper — same family, lower opacity balances the darker shade |

## Affected Files
- `components/ScriptList.tsx` — change `bg-accent-100/90` → `bg-accent-100/50` on `<aside>`

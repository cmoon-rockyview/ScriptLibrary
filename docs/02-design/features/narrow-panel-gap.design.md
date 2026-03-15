---
feature: narrow-panel-gap
phase: design
status: completed
---

# Design: Narrow Gap Between Left and Right Panel

## Change Location
`components/ScriptList.tsx` — drag handle div (~line 528).

## Before
```tsx
className="flex-shrink-0 w-2 mx-2 flex items-center justify-center cursor-col-resize group"
```
Total gap: 8px (mx-2 left) + 8px (w-2) + 8px (mx-2 right) = **24px**

## After
```tsx
className="flex-shrink-0 w-1 mx-1 flex items-center justify-center cursor-col-resize group"
```
Total gap: 4px (mx-1 left) + 4px (w-1) + 4px (mx-1 right) = **12px**

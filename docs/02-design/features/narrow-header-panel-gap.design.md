---
feature: narrow-header-panel-gap
phase: design
status: completed
---

# Design: Narrow Gap Between Header and Panels

## Change Location
`app/(app)/layout.tsx:30` — `<main>` className.

## Before
```
py-3   →  12px top + 12px bottom
```

## After
```
pt-1 pb-3  →  4px top + 12px bottom
```

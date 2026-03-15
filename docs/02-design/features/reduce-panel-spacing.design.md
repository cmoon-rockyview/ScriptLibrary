---
feature: reduce-panel-spacing
phase: design
status: completed
---

# Design: Reduce Panel Spacing

## Changes

### 1. `app/(app)/layout.tsx` — main wrapper padding
```
Before: py-8   (32px top + 32px bottom)
After:  py-3   (12px top + 12px bottom)
```

### 2. `components/NavBar.tsx` — navbar inner div padding
```
Before: py-4   (16px top + 16px bottom)
After:  py-2   (8px top + 8px bottom)
```

Both are single-class changes. No structural changes needed.

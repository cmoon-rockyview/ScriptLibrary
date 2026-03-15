---
feature: folder-grid-layout
phase: design
status: completed
---

# Design: Folder Grid Layout

## Change Location
`components/ScriptList.tsx` — the folder cards container div (around line 591).

## Before
```tsx
<div className="flex flex-col gap-2">
```

## After
```tsx
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
```

## Notes
- `FolderCard` already uses `w-full` so it fills its grid cell correctly.
- No changes required to `FolderCard.tsx`.
- Responsive breakpoints match Tailwind defaults (sm = 640px, lg = 1024px).

---
feature: dropzone-to-sidebar
phase: design
status: completed
created: 2026-03-14
---

# Design: Move Drop Zone Hint to Bottom of Left Sidebar

## Current Layout (ScriptList.tsx)

```
<aside>                        ← LEFT panel
  <FolderSidebar />
</aside>
<divider />
<div flex-1>                   ← RIGHT panel
  [DROP ZONE HINT] ← REMOVE from here
  [folder cards]
  [search bar]
  [type tabs]
  [script cards]
</div>
```

## Target Layout

```
<aside flex-col>               ← LEFT panel
  <FolderSidebar />
  [DROP ZONE HINT] ← ADD here (at bottom)
</aside>
<divider />
<div flex-1>                   ← RIGHT panel
  [folder cards]
  [search bar]
  [type tabs]
  [script cards]
</div>
```

## Implementation Details

### `components/ScriptList.tsx`

**1. Update `<aside>` classes**
Add `flex flex-col` so the sidebar and hint stack vertically:
```tsx
<aside className="flex-shrink-0 pt-1 min-w-0 flex flex-col" style={{ width: `${sidebarWidth}%` }}>
```

**2. Remove drop zone hint from right panel**
Delete the block at lines 412–450 (the `{folderImportState?.isProcessing ? ... : ... : ...}` ternary).

**3. Add drop zone hint at bottom of `<aside>`**
After `<FolderSidebar />`, append a compacted version of the three-state hint.
- Use `mt-auto pt-3` to push it to the bottom of the sidebar.
- Reduce font sizes slightly (`text-xs`) since the sidebar is narrower than the right panel.
- Keep the same three states and class structure so it remains visually consistent.

### Styling Adjustments for Sidebar Width
- `py-3 px-3` instead of `py-5 px-5` (less padding for narrow column)
- `text-xs` throughout (sidebar is narrower)
- Banner layout: keep `flex items-center gap-2` but drop the large folder icon box to save space

---
feature: current-folder-breadcrumb
phase: design
status: completed
---

# Design: Show Current Folder on Right Panel

## Location
`components/ScriptList.tsx` — top of the right panel `<div>`, above the search bar row.

## Logic
Add a `useMemo` called `folderBreadcrumb` that builds an ordered array of folders
from root to the selected folder by walking `parent_id` up the tree.

```
folderBreadcrumb: Folder[]   (empty when selectedFolderId === null)
```

## UI
```
[folder icon] All Scripts                    ← no folder selected
[folder icon] Database  ›  Maintenance       ← nested folder selected
              ↑ clickable   ↑ current (bold, not clickable)
```

Placed in a small bar directly above the search bar row inside the right panel.

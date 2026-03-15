# Design: sidebar-auto-expand

## Overview
`FolderSidebar` already receives `selectedFolderId` as a prop and manages `collapsedFolderIds` as internal state. A single `useEffect` watching `selectedFolderId` is all that is needed — no prop changes to `ScriptList`.

## Component: FolderSidebar.tsx

### useEffect (new)
Place after the `collapsedFolderIds` state declaration, before the drag handlers.

```ts
// Auto-expand the selected folder and all its ancestors when selection changes
useEffect(() => {
  if (!selectedFolderId) return;

  const toExpand = new Set<string>();
  toExpand.add(selectedFolderId);

  // Walk up the parent chain and collect all ancestors
  let current = folderMap.get(selectedFolderId);
  while (current?.parent_id) {
    toExpand.add(current.parent_id);
    current = folderMap.get(current.parent_id);
  }

  setCollapsedFolderIds((prev) => {
    const next = new Set(prev);
    toExpand.forEach((id) => next.delete(id));
    return next;
  });
}, [selectedFolderId]);
```

### Dependencies note
- `folderMap` is already defined as a `useMemo` above the new effect — no extra work needed.
- `selectedFolderId` is already a prop — no new props required.

## Data Flow
```
User clicks FolderCard (right panel)
  → handleSelectFolder(id) in ScriptList
  → selectedFolderId prop updates in FolderSidebar
  → useEffect fires
  → collapsedFolderIds removes selected folder + ancestors
  → sidebar re-renders with those nodes expanded
```

## Acceptance Criteria
- [ ] `useEffect` added with `[selectedFolderId]` dependency
- [ ] Selected folder's ID removed from `collapsedFolderIds`
- [ ] All ancestor IDs also removed from `collapsedFolderIds`
- [ ] Effect does nothing when `selectedFolderId` is null
- [ ] No new props added to FolderSidebar or ScriptList

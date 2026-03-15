# Design: Child Folder Collapse / Expand (3-Level Tree)

**Feature**: child-folder-collapse
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Plan ref**: `docs/01-plan/features/child-folder-collapse.plan.md`

---

## 1. Scope

Single file: `components/FolderSidebar.tsx`. Six targeted changes — no new state, no new props, no other files.

---

## 2. Change A — `folderMap` useMemo

Add alongside the existing `flatNodes` useMemo (after line 81 in the current file). This map is used by the ancestor-aware collapse render guard (Change F) to walk the parent chain without rebuilding a Map per node.

```typescript
// Add after the existing flatNodes useMemo:
const folderMap = useMemo(
  () => new Map(folders.map((f) => [f.id, f])),
  [folders],
);
```

---

## 3. Change B — Replace `rootFoldersWithChildren` with `foldersWithChildren`

**Location**: The "Collapse / Expand All" block added by the `sidebar-collapse-all` feature, immediately after `toggleCollapse`.

### Old
```typescript
// ── Collapse / Expand All (feature sidebar-collapse-all) ─────────────────
const rootFoldersWithChildren = folders.filter(
  (f) => f.parent_id === null && folders.some((c) => c.parent_id === f.id)
);

const allCollapsed =
  rootFoldersWithChildren.length > 0 &&
  rootFoldersWithChildren.every((f) => collapsedFolderIds.has(f.id));

function handleToggleCollapseAll() {
  if (allCollapsed) {
    setCollapsedFolderIds(new Set());
  } else {
    setCollapsedFolderIds(new Set(rootFoldersWithChildren.map((f) => f.id)));
  }
}
```

### New
```typescript
// ── Collapse / Expand All (extended to all depths by child-folder-collapse) ──
const foldersWithChildren = folders.filter(
  (f) => folders.some((c) => c.parent_id === f.id)
);

const allCollapsed =
  foldersWithChildren.length > 0 &&
  foldersWithChildren.every((f) => collapsedFolderIds.has(f.id));

function handleToggleCollapseAll() {
  if (allCollapsed) {
    setCollapsedFolderIds(new Set());
  } else {
    setCollapsedFolderIds(new Set(foldersWithChildren.map((f) => f.id)));
  }
}
```

---

## 4. Change C — Collapse-All button visibility guard (JSX)

**Location**: The `{/* ── Section heading + Collapse/Expand All toggle ─────────────── */}` div in the render section.

### Old
```tsx
{rootFoldersWithChildren.length > 0 && (
  <button
    onClick={handleToggleCollapseAll}
```

### New
```tsx
{foldersWithChildren.length > 0 && (
  <button
    onClick={handleToggleCollapseAll}
```

---

## 5. Change D — Move guard: allow depth-1 targets (guards 3 & 4)

**Location**: `handleMoveFolder` function.

### Old
```typescript
    // Guard 3 (MVP): Target must be a root-level folder.
    // This enforces the 2-level depth limit — you can't create depth-2 children.
    const targetFolder = folders.find((f) => f.id === newParentId);
    if (!targetFolder || targetFolder.parent_id !== null) return;

    // Guard 4 (MVP): The folder being moved must not have children.
    // Moving a folder-with-children under another folder would create depth 2+.
    const sourceHasChildren = folders.some((f) => f.parent_id === folderId);
    if (sourceHasChildren) return;
```

### New
```typescript
    // Guard 3: Target may be depth-0 or depth-1 (resulting depth ≤ 2).
    const targetFolder = folders.find((f) => f.id === newParentId);
    if (!targetFolder) return;
    const targetDepth = targetFolder.parent_id === null ? 0 : 1;
    if (targetDepth > 1) return;

    // Guard 4: Block depth-3+ — source with children cannot move under a depth-1 target.
    const sourceHasChildren = folders.some((f) => f.parent_id === folderId);
    if (sourceHasChildren && targetDepth >= 1) return;
```

---

## 6. Change E — Depth cap for "Add sub-folder" icon: depth 0 → depth < 2

**Location**: Inside the normal folder row render, the "Add sub-folder" button.

### Old
```tsx
                    {/* Add sub-folder — only shown on root-level folders (depth 0) */}
                    {node.depth === 0 && (
                      <button
                        onClick={() => handleShowChildInput(node.id)}
                        className="p-0.5 text-slate-400 hover:text-indigo-600 rounded"
                        title="Add sub-folder"
                      >
```

### New
```tsx
                    {/* Add sub-folder — shown on depth-0 and depth-1 folders (3-level cap) */}
                    {node.depth < 2 && (
                      <button
                        onClick={() => handleShowChildInput(node.id)}
                        className="p-0.5 text-slate-400 hover:text-indigo-600 rounded"
                        title="Add sub-folder"
                      >
```

---

## 7. Change F — Ancestor-aware collapse render guard

**Location**: Inside `flatNodes.map((node) => { ... })`, the existing collapse guard (Guard 2).

### Old
```typescript
        // Guard 2: skip children of collapsed parents — but NOT during search
        // (during search, ancestors are force-shown so matching children are visible)
        if (
          !folderSearch.trim() &&
          node.depth > 0 &&
          node.parent_id &&
          collapsedFolderIds.has(node.parent_id)
        ) {
          return null;
        }
```

### New
```typescript
        // Guard 2: skip nodes whose any ancestor is collapsed — but NOT during search
        // (during search, ancestors are force-shown so matching children are visible)
        if (!folderSearch.trim() && node.depth > 0 && node.parent_id) {
          let ancestor = folderMap.get(node.parent_id);
          while (ancestor) {
            if (collapsedFolderIds.has(ancestor.id)) return null;
            ancestor = ancestor.parent_id ? folderMap.get(ancestor.parent_id) : undefined;
          }
        }
```

The `folderMap` from Change A makes this O(depth) per node rather than O(n).

---

## 8. Acceptance criteria mapping

| # | Criteria | Change |
|---|----------|--------|
| AC-01 | Depth-1 folder shows "+" icon | E |
| AC-02 | Grandchild appears indented under depth-1 parent | E (creation enabled) |
| AC-03 | Depth-1 folder shows collapse chevron when it has children | (already generic — no change needed) |
| AC-04 | Clicking chevron on depth-1 folder hides/shows grandchildren | F |
| AC-05 | Collapsing depth-0 also hides grandchildren | F |
| AC-06 | "Collapse All" collapses depth-0 and depth-1 folders | B |
| AC-07 | "Expand All" expands all folders | B |
| AC-08 | Creating a grandchild via "+" on depth-1 works | E |
| AC-09 | Dragging a leaf folder onto depth-1 folder makes it depth-2 | D |
| AC-10 | Depth-2 folders do NOT show "+" icon | E |
| AC-11 | Individual toggles at all depths work independently | (existing toggleCollapse — no change) |
| AC-12 | Search bypasses collapse and shows matches at any depth | (existing search bypass — no change) |

---

## 9. No-change list

- `collapsedFolderIds` state — unchanged
- `toggleCollapse` function — unchanged
- `handleShowChildInput` — unchanged (already accepts any parentFolderId)
- All drag handlers for scripts — unchanged
- Props interface — unchanged
- No other files change

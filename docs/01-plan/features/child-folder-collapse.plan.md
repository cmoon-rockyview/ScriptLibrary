# Plan: Child Folder Collapse / Expand (3-Level Tree)

**Feature**: child-folder-collapse
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: User request — "all the child folders must have function to collapse and expand their child folders"
**Depends on**: `nested-folders` (2-level tree already implemented)

---

## 1. Overview

The current sidebar supports a **2-level folder tree** (root → child). Child folders are prevented from having their own children, so their collapse toggle is never shown. This feature lifts the depth cap to **3 levels** (root → child → grandchild) and ensures that every level of the tree — not just root — shows a collapse/expand chevron when it has children. The existing ancestor-only collapse render guard is also fixed to correctly hide grandchildren when any ancestor is collapsed.

---

## 2. Problem Statement

| Today | After this feature |
|-------|--------------------|
| Only root folders (depth 0) can have children | Depth-0 and depth-1 folders can have children |
| Only root folders show a collapse/expand toggle | Any folder with children shows the toggle |
| Collapse render guard checks only the direct parent | Guard checks all ancestors — grandchildren stay hidden when grandparent is collapsed |
| "+" icon hidden on depth-1 folders | "+" icon shown on depth-1 folders |
| "Collapse All / Expand All" only applies to root folders | Applies to all folders with children at any depth |

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Depth-1 folders show a collapse/expand chevron when they have children |
| P0 | Depth-1 folders show a "+" icon so the user can create grandchild folders |
| P0 | Grandchildren (depth-2) are hidden when their parent (depth-1) is collapsed |
| P0 | Grandchildren are also hidden when their grandparent (depth-0) is collapsed, even if the parent is not explicitly collapsed |
| P1 | "Collapse All / Expand All" button collapses/expands all folders with children at any depth |
| P1 | Folder move (drag) allows dropping onto depth-1 folders (creating depth-2 children) |
| P2 | Max enforced depth: 3 levels (UI blocks creation of depth-3 folders) |

---

## 4. Non-Goals

- No depth beyond 3 levels (root → child → grandchild) in this iteration
- No breadcrumb navigation
- No visual level indicators (colour-coded indentation, icons per depth)
- No persistent collapse state across page reloads

---

## 5. Key Changes

### 5.1 Depth Cap: 2 → 3

Current guard that hides "+" on depth-1 folders:
```tsx
{node.depth === 0 && (  /* Add sub-folder */  )}
```

New guard (show "+" for depth 0 and depth 1, hide at depth 2):
```tsx
{node.depth < 2 && (  /* Add sub-folder */  )}
```

Affects: `FolderSidebar.tsx` — the "Add sub-folder" button.

### 5.2 Folder Move: Allow Depth-1 Targets

Current guard 3 in `handleMoveFolder`:
```typescript
// Guard 3 (MVP): Target must be a root-level folder.
if (!targetFolder || targetFolder.parent_id !== null) return;
```

New guard 3 (allow depth-1 targets, block depth-2+ targets):
```typescript
// Guard 3: Target may be depth-0 or depth-1 (creating at most depth-2 children).
// Determine target depth:
const targetDepth = targetFolder.parent_id === null ? 0 : 1;
if (targetDepth > 1) return;
```

Current guard 4 blocks moving a folder-with-children (to prevent depth 2+). With 3-level support this guard must be updated to allow it when the resulting depth would not exceed 2:
```typescript
// Guard 4: The source folder's own children would end up at targetDepth+1.
// Block if that would exceed depth 2.
const sourceHasChildren = folders.some((f) => f.parent_id === folderId);
if (sourceHasChildren && targetDepth >= 1) return; // would create depth 3+
```

### 5.3 Ancestor-Aware Collapse Rendering

Current guard (direct parent only):
```typescript
if (
  !folderSearch.trim() &&
  node.depth > 0 &&
  node.parent_id &&
  collapsedFolderIds.has(node.parent_id)
) {
  return null;
}
```

Problem: for a grandchild (depth 2), if the grandparent (depth 0) is collapsed the parent (depth 1) is not rendered, but the grandchild guard only checks its direct parent (depth 1) — which may not be in `collapsedFolderIds`. The grandchild would render orphaned.

Fix — walk the full ancestor chain:
```typescript
if (!folderSearch.trim() && node.depth > 0) {
  // Hide this node if any ancestor is collapsed
  const isAncestorCollapsed = ((): boolean => {
    const folderMap = new Map(folders.map((f) => [f.id, f]));
    let current = folderMap.get(node.parent_id!);
    while (current) {
      if (collapsedFolderIds.has(current.id)) return true;
      current = current.parent_id ? folderMap.get(current.parent_id) : undefined;
    }
    return false;
  })();
  if (isAncestorCollapsed) return null;
}
```

Note: `folderMap` is derived from `folders` so it should be memoised or extracted to avoid rebuilding per-node. A `useMemo` at the top of the component handles this.

### 5.4 Collapse-All Scope

Current `handleToggleCollapseAll` only considers `rootFoldersWithChildren` (depth-0 with children).

Update to include all folders with children at any depth:
```typescript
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

The "Collapse All / Expand All" button visibility guard also updates:
```tsx
{foldersWithChildren.length > 0 && ( /* button */ )}
```

---

## 6. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FolderSidebar.tsx` | Modify | 4 targeted changes (depth cap, move guard, collapse render, collapse-all scope) |

No other files change — the data model already supports arbitrary depth via `parent_id`.

---

## 7. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | Depth-1 folder shows "+" icon (create grandchild) | P0 |
| AC-02 | Grandchild folder appears indented under depth-1 parent | P0 |
| AC-03 | Depth-1 folder shows collapse chevron when it has children | P0 |
| AC-04 | Clicking chevron on a depth-1 folder hides/shows its grandchildren | P0 |
| AC-05 | When a depth-0 folder is collapsed, its grandchildren are also hidden (even if the depth-1 parent is not individually collapsed) | P0 |
| AC-06 | "Collapse All" collapses depth-0 and depth-1 folders that have children | P1 |
| AC-07 | "Expand All" expands all folders that have children | P1 |
| AC-08 | Creating a grandchild folder via "+" on a depth-1 folder works | P0 |
| AC-09 | Dragging a leaf folder onto a depth-1 folder makes it a depth-2 child | P1 |
| AC-10 | Depth-2 folders do NOT show a "+" icon (cap enforced) | P2 |
| AC-11 | Individual collapse toggles at all depths continue to work independently | P0 |
| AC-12 | Search bypasses collapse and shows matching folders at any depth | P0 |

---

## 8. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and change list | This document |
| Design | Exact code diffs for all 4 changes | `child-folder-collapse.design.md` |
| Do | Implement 4 changes in `FolderSidebar.tsx` | Updated component |
| Check | Gap analysis | `child-folder-collapse.analysis.md` |
| Report | Completion report | `child-folder-collapse.report.md` |

# Design: Sidebar Collapse / Expand All Folders

**Feature**: sidebar-collapse-all
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Plan ref**: `docs/01-plan/features/sidebar-collapse-all.plan.md`

---

## 1. Scope

Single file change only: `components/FolderSidebar.tsx`.

---

## 2. Derived state

Two derived values are computed inline — no new `useState` required.

```typescript
// All root folders that have at least one child
const rootFoldersWithChildren = folders.filter(
  (f) => f.parent_id === null && folders.some((c) => c.parent_id === f.id)
);

// True when every collapsible root folder is in the collapsed set
const allCollapsed =
  rootFoldersWithChildren.length > 0 &&
  rootFoldersWithChildren.every((f) => collapsedFolderIds.has(f.id));
```

Place these two lines immediately after the `toggleCollapse` function (after line 419 in the current file) so they are in scope for the render section.

---

## 3. New handler: `handleToggleCollapseAll`

Add after `toggleCollapse` (before the render return):

```typescript
function handleToggleCollapseAll() {
  if (allCollapsed) {
    // Expand all: clear the collapsed set
    setCollapsedFolderIds(new Set());
  } else {
    // Collapse all: add every collapsible root folder
    setCollapsedFolderIds(
      new Set(rootFoldersWithChildren.map((f) => f.id))
    );
  }
}
```

---

## 4. Section heading — exact JSX replacement

### Current (lines 429-432)

```tsx
{/* ── Section heading ───────────────────────────────────────────── */}
<p className="text-xs font-semibold text-slate-400 uppercase tracking-wide px-2 mb-1">
  Folders
</p>
```

### Replacement

```tsx
{/* ── Section heading + Collapse/Expand All toggle ─────────────── */}
<div className="flex items-center justify-between px-2 mb-1">
  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
    Folders
  </p>
  {rootFoldersWithChildren.length > 0 && (
    <button
      onClick={handleToggleCollapseAll}
      className="text-xs text-slate-400 hover:text-indigo-600 transition-colors"
      title={allCollapsed ? 'Expand all folders' : 'Collapse all folders'}
    >
      {allCollapsed ? 'Expand All' : 'Collapse All'}
    </button>
  )}
</div>
```

Key decisions:
- `justify-between` pushes the button to the far right of the heading row.
- The button is hidden (`rootFoldersWithChildren.length > 0` guard) when no folders have children, satisfying AC-05.
- Label and `title` both flip atomically with `allCollapsed`.
- No icon — text label is clearer in the narrow sidebar and consistent with VS Code's pattern.

---

## 5. Interaction with search mode

The existing search bypass at render time (lines 499-506) already skips the collapse guard when `folderSearch.trim()` is non-empty, so children are always visible during search. The collapse-all handler still writes to `collapsedFolderIds`, but those IDs are ignored by the renderer while search is active. This is correct and requires no additional handling.

---

## 6. Placement summary in the file

```
line 409  toggleCollapse()            ← existing
line 420  [NEW] rootFoldersWithChildren (derived)
line 424  [NEW] allCollapsed (derived)
line 426  [NEW] handleToggleCollapseAll()
line 428  ── Render ──
line 429  <div className="flex items-center justify-between px-2 mb-1">  ← replaces <p>
```

---

## 7. Acceptance criteria mapping

| # | Criteria | Implemented by |
|---|----------|----------------|
| AC-01 | Button appears when ≥1 root folder has children | `rootFoldersWithChildren.length > 0` guard |
| AC-02 | "Collapse All" collapses all root folders | `handleToggleCollapseAll` → else branch |
| AC-03 | Label changes to "Expand All" after collapsing | `allCollapsed` boolean drives label |
| AC-04 | "Expand All" expands all root folders | `handleToggleCollapseAll` → if branch |
| AC-05 | Button hidden when no folders have children | `rootFoldersWithChildren.length > 0` guard |
| AC-06 | Individual toggles continue to work | `toggleCollapse` is unchanged |

---

## 8. No-change list

- `collapsedFolderIds` state type and initialiser — unchanged
- `toggleCollapse` function — unchanged
- All drag handlers — unchanged
- All CRUD handlers — unchanged
- Props interface — unchanged
- No other files change

# Plan: Sidebar Collapse / Expand All Folders

**Feature**: sidebar-collapse-all
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-12

---

## 1. Overview

The sidebar already supports collapsing and expanding individual root folders via a
chevron toggle on each folder row. This feature adds a **global Collapse All / Expand All**
control so the user can fold the entire folder tree or open it in one click.

---

## 2. Problem Statement

When the user has many folders, individually collapsing each one is tedious. There is no
way to quickly collapse the entire tree to get a compact overview, or expand it all to
see every child folder at once.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | A single button collapses all root folders at once |
| P0 | The same button (or a paired button) expands all root folders at once |
| P1 | The button state reflects current tree state (shows "Expand All" when all collapsed, "Collapse All" when any are expanded) |
| P2 | Tooltip clarifies the action on hover |

---

## 4. Non-Goals

- No per-depth collapse (only root folders are collapsible in the MVP 2-level tree)
- No persistent collapse state across page reloads
- No animation beyond the existing chevron transition

---

## 5. Key Design Decision: One Button vs. Two Buttons

| Option | Approach |
|--------|----------|
| A — Toggle button | Single button that collapses when anything is expanded, expands when everything is collapsed |
| B — Two buttons | Separate "Collapse All" and "Expand All" buttons always visible |

**Chosen: Option A (Toggle button)**

Reasons:
- Simpler UI — one button, less clutter in the narrow sidebar
- The current state drives the label/icon so it's always clear what will happen
- Consistent with common IDE sidebar patterns (VS Code, etc.)

**Toggle logic:**
```
if any root folder is expanded (not in collapsedFolderIds):
  action = Collapse All → add all root folder IDs to collapsedFolderIds
else (all root folders are collapsed):
  action = Expand All  → clear collapsedFolderIds
```

---

## 6. User Flow

```
Sidebar shows Finance (expanded), HR (expanded), IT (collapsed)
        ↓
User clicks "Collapse All" button
        ↓
All root folders collapse → Finance ▶, HR ▶, IT ▶
Button label changes to "Expand All"
        ↓
User clicks "Expand All"
        ↓
All root folders expand → Finance ▼, HR ▼, IT ▼
```

---

## 7. MVP Feature Scope

### 7.1 Collapse/Expand All Button

- Small text button or icon button placed to the right of the "Folders" section heading.
- Label: **"Collapse All"** when at least one root folder is expanded.
- Label: **"Expand All"** when all collapsible root folders are collapsed (or there are none).
- Hidden when there are no folders with children (no collapse action is possible).
- `onClick` calls a new `handleToggleCollapseAll()` function.

### 7.2 `handleToggleCollapseAll` logic

```typescript
function handleToggleCollapseAll() {
  const rootFoldersWithChildren = folders.filter(
    (f) => f.parent_id === null && folders.some((c) => c.parent_id === f.id)
  );
  const allCollapsed = rootFoldersWithChildren.every((f) =>
    collapsedFolderIds.has(f.id)
  );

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

## 8. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FolderSidebar.tsx` | Modify | Add `handleToggleCollapseAll`; add toggle button next to "Folders" heading |

No other files change.

---

## 9. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | "Collapse All" button appears next to "Folders" heading when at least one root folder has children | P0 |
| AC-02 | Clicking "Collapse All" collapses all root folders | P0 |
| AC-03 | After collapsing all, button label changes to "Expand All" | P1 |
| AC-04 | Clicking "Expand All" expands all root folders | P0 |
| AC-05 | Button is hidden when no folders have children | P1 |
| AC-06 | Individual folder collapse toggles continue to work independently | P0 |

---

## 10. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements | This document |
| Design | Exact button placement, logic, and JSX | `sidebar-collapse-all.design.md` |
| Do | Implement in `FolderSidebar.tsx` | Updated component |
| Check | Gap analysis | `sidebar-collapse-all.analysis.md` |
| Report | Completion report | `sidebar-collapse-all.report.md` |

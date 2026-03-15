# Plan: Nested Folders (Child Folders & Folder Move)

**Feature**: nested-folders
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7.6

---

## 1. Overview

Allow users to organise folders into a **parent–child hierarchy** — i.e. create sub-folders inside an existing folder, and move a folder to become a child of another folder. The sidebar will display the resulting tree with indentation. Selecting a parent folder shows scripts from that folder **and all its descendants**.

This builds directly on the flat `create-folders` feature already shipped.

---

## 2. Problem Statement

The current flat folder list becomes unmanageable as the library grows. A user who works across multiple projects (e.g. "HR", "Finance", "Infrastructure") wants to further subdivide each area into topic folders (e.g. "Finance → Reports", "Finance → ETL"). Without nesting, every folder sits at the same level and the sidebar becomes a long undifferentiated list.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | User can create a child folder under an existing folder |
| P0 | Sidebar displays folders as an indented tree |
| P0 | Selecting a parent folder shows scripts from that folder AND all descendant folders |
| P0 | User can move an existing folder to be a child of another folder (drag or context action) |
| P1 | User can move a child folder back to root level (un-nest) |
| P1 | Deleting a parent folder prompts: move children to root OR delete children too |
| P2 | Collapse/expand a parent folder in the sidebar to hide its children |

---

## 4. Non-Goals (MVP)

- No nesting deeper than **2 levels** (root → child) for the MVP UI; the data model will support unlimited depth but the sidebar will only visually distinguish 2 levels
- No folder reordering within a level (alphabetical within each level is sufficient)
- No folder icons or colour-coded nesting levels
- No bulk move (move multiple folders at once)
- No keyboard-only tree navigation

---

## 5. Key Design Decisions

### 5.1 Data Model: Adjacency List (parent_id column)

Add a nullable `parent_id` column to the `folders` table:

```
folders.parent_id → folders.id   (self-referential FK, nullable)
```

- `NULL` = root-level folder
- Non-null = child of the referenced folder

**Why adjacency list over nested sets or closure table?**

| Approach | Read complexity | Write complexity | Fits this app? |
|----------|----------------|-----------------|----------------|
| Adjacency list (parent_id) | Simple; requires one recursive step in JS | Simple INSERT/UPDATE | ✅ Yes — depth limit keeps reads trivial |
| Closure table | Very fast reads | Complex writes | Overkill for 2-level limit |
| Nested sets | Fast reads | Expensive writes | Overkill |

With a 2-level cap and a small number of folders (< 200 expected), building the tree in JavaScript after fetching all folders is fast enough; no recursive SQL queries are needed.

### 5.2 Depth Limit: 2 Levels

- Level 0 (root): top-level folders
- Level 1: children of root folders
- Level 2+ children are **blocked** in the UI (the "create child" button is hidden on level-1 folders)

The DB column has no depth constraint so we can lift the limit later without a migration.

### 5.3 Selecting a Parent Folder

When a parent folder is selected, the script list shows:
- Scripts directly assigned to that folder (`folder_id = parent.id`)
- Scripts assigned to any child of that folder (`folder_id IN (child_ids)`)

This is computed client-side from the already-fetched folder list and script list.

### 5.4 Moving a Folder

Two interaction paths:
1. **Drag a folder row** in the sidebar → drop onto another folder row → updates `parent_id`
2. **Context button** ("Move to…" or a dedicated drag handle) — keeps the interaction discoverable on touch/small screens

Circular reference prevention: when computing valid drop targets, exclude the folder itself and all of its descendants.

### 5.5 Deleting a Parent Folder

The existing delete confirmation (feature 7-5) must be extended with a third option when the folder being deleted has children:

| Option | Behaviour |
|--------|-----------|
| Delete folder only | Scripts become Unfiled; child folders move to root |
| Delete folder and scripts | Scripts in folder soft-deleted; child folders move to root |
| Delete folder, scripts, and children | Recursively soft-deletes folder + all children + all their scripts |

---

## 6. Data Model

### Change to `folders` Table

```sql
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_folders_parent_id ON folders (parent_id);
```

`ON DELETE SET NULL` ensures that if a parent folder is hard-deleted (which we avoid — we use soft delete), its children fall back to root.

### Updated TypeScript `Folder` Interface

```ts
export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;   // ← NEW: null = root level
  created_by: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}
```

### New Helper Type

```ts
/** A folder node in the client-side tree, with its children attached */
export interface FolderNode extends Folder {
  children: FolderNode[];
  depth: number;              // 0 = root, 1 = first child level
}
```

---

## 7. MVP Feature Scope

### 7.1 Sidebar Tree Display

- Root folders render at the existing indent level
- Child folders render indented ~12px beneath their parent
- Parent folders get a collapse/expand toggle (▶/▼) if they have children
- Folder badge counts show scripts in the folder **plus** all descendants

### 7.2 Create Child Folder

- On hover, root-level folders show a small "+" icon (in addition to rename/delete icons)
- Clicking "+" opens the same inline input as "New Folder" but saves with `parent_id = folder.id`
- Child folders do NOT show the "+" icon (2-level limit)

### 7.3 Move Folder (Drag Folder onto Folder)

- Each folder row is both a drag source (for moving the folder itself) and a drop target (for receiving a folder or script)
- Drag protocol differentiation: the `dataTransfer` type will use:
  - `text/plain` → script ID (already used — assign script to folder)
  - `application/x-folder-id` → folder ID (new — move folder into folder)
- On drop of `application/x-folder-id`: update `parent_id` of the dragged folder
- Guard: do not allow dropping a folder onto itself or onto one of its own descendants

### 7.4 Move Folder to Root (Un-nest)

- A "Move to root" option appears in the context actions for child folders
- Sets `parent_id = null` in Supabase

### 7.5 Extended Delete Confirmation

- If the folder being deleted has children, show a third button: "Delete folder, scripts, and all sub-folders"
- Children that are not deleted move to root level (`parent_id = null`)

---

## 8. UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│  📁 Folders                                                  │
│                                                              │
│  All Scripts                                          (24)   │
│  ──────────────────────────────────────────────────────────  │
│  ▼ Finance                                            (10)   │
│      Reports                                          (4)    │
│      ETL Jobs                                         (3)    │
│      Admin                                            (3)    │
│  ▶ HR                                                 (7)    │  ← collapsed
│  Infrastructure                                       (5)    │  ← no children
│  ──────────────────────────────────────────────────────────  │
│  + New Folder                                                │
└──────────────────────────────────────────────────────────────┘
```

- Parent badge count = own scripts + all descendant scripts
- Clicking a parent with collapsed children shows the parent's scripts + all descendant scripts (the children don't need to be expanded to use them for filtering)

---

## 9. Script Count Logic

```
scriptCountByFolder[folderId] =
  scripts where folder_id === folderId                        (direct)
  + scripts where folder_id IN descendantIds(folderId)        (inherited)
```

`descendantIds()` is a pure JS function that walks the `FolderNode` tree built client-side.

The sidebar badge and "All Scripts" count both use this computed value, consistent with the current tab filter (same as the existing `scriptCountByFolder` in `ScriptList`).

---

## 10. Circular Reference Prevention

Before allowing a drag-drop move of folder A → folder B:

1. Collect the set of all descendants of A (recursively)
2. If B is in that set, or B === A, reject the drop (no visual drop feedback)

This is a pure client-side check over the already-fetched folder list.

---

## 11. Affected Files

| File | Change Type |
|------|-------------|
| `supabase/schema.sql` | Add `parent_id` column + index to `folders` |
| `types/script.ts` | Add `parent_id` to `Folder`; add `FolderNode` type |
| `components/FolderSidebar.tsx` | Refactor flat list → tree; add create-child, folder-drag-move, expand/collapse |
| `components/ScriptList.tsx` | Update `scriptCountByFolder` to sum descendants; pass tree-aware data |
| `app/(app)/page.tsx` | No change (already fetches all folders) |

---

## 12. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | User can create a child folder by clicking "+" on a root folder | P0 |
| AC-02 | Child folder appears indented under its parent in the sidebar | P0 |
| AC-03 | Selecting a parent folder shows scripts from the parent AND all children | P0 |
| AC-04 | User can drag a folder onto another folder to make it a child | P0 |
| AC-05 | Dropping a folder onto itself or its own descendant is blocked | P0 |
| AC-06 | User can move a child folder back to root level | P1 |
| AC-07 | Parent folder badge count includes scripts from all descendants | P1 |
| AC-08 | Collapsing a parent folder hides its children in the sidebar | P2 |
| AC-09 | Deleting a parent folder with children shows extended confirmation | P1 |
| AC-10 | "+" icon is hidden on child folders (2-level limit enforced) | P0 |
| AC-11 | Dragging a script card onto a parent or child folder works (existing feature preserved) | P0 |

---

## 13. Implementation Risks & Mitigations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Circular reference bug (folder moved under its own descendant) | Medium | Client-side guard before calling Supabase |
| Badge counts become stale after folder move | Medium | Recompute `scriptCountByFolder` from updated folder list in state |
| Drag disambiguation (folder vs. script drag) | Low | Different `dataTransfer` MIME types per drag source |
| Sidebar grows visually complex with deep trees | Low | 2-level cap keeps it manageable for MVP |

---

## 14. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| 3+ levels of nesting | Remove the 2-level cap; add recursive sidebar rendering |
| Breadcrumb navigation | Show "Finance > Reports" when a child folder is selected |
| Folder move via modal | "Move to…" picker for touch/mobile users |
| Script multi-folder membership | Would require a junction table — current model only supports one folder per script |

---

## 15. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, data model, UI layout | This document |
| Design | DB migration SQL, updated component props, drag protocol spec, tree-build algorithm | `nested-folders.design.md` |
| Do | Implement migration, refactor `FolderSidebar` to tree, update count logic | Working nested folders |
| Check | Gap analysis vs design | `nested-folders.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `nested-folders.report.md` |

# Plan: Virtual Folders for Script Organization

**Feature**: create-folders
**Phase**: Plan
**Date**: 2026-03-13
**Status**: In Progress

---

## 1. Overview

Add **virtual folders** to the Script Library so users can organise their scripts into named groups. Folders are not filesystem directories — they are Supabase records linked to scripts. Users can create, rename, and delete folders, and can drag and drop scripts from the main list into a folder to assign them.

---

## 2. Problem Statement

As the script library grows, having all scripts in a flat list becomes hard to navigate. Users need a way to group related scripts (e.g. "Database Maintenance", "Reporting", "ETL Jobs") without changing script types or relying only on tags.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | User can create a named folder |
| P0 | User can drag a script card onto a folder to assign it |
| P0 | Folder view shows only the scripts assigned to that folder |
| P0 | "All Scripts" view still works and shows every script regardless of folder |
| P1 | User can rename a folder |
| P1 | User can delete a folder (scripts become unassigned — not deleted) |
| P2 | Script card shows its folder name as a label |
| P2 | Script edit form allows changing the folder assignment via dropdown |

---

## 4. Non-Goals (MVP)

- No nested folders (flat folder list only)
- No folder-level permissions or sharing
- No folder ordering / sorting (alphabetical is fine)
- A script belongs to at most **one** folder (no multi-folder membership)
- No folder icons or colours (text labels only for MVP)

---

## 5. Key Design Decision: One Folder Per Script

A script can belong to **zero or one** folder. This is the simplest correct model:

- `scripts.folder_id` — nullable UUID foreign key referencing `folders.id`
- `NULL` means "Unfiled" (no folder assigned)
- Reassigning a script moves it out of the old folder automatically

This avoids a join table and keeps queries simple.

---

## 6. Data Model

### New Table: `folders`

| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` (PK) | Auto-generated |
| `name` | `text` NOT NULL | Folder display name — e.g. "Database Maintenance" |
| `created_by` | `text` | Defaults to `local_user` for MVP |
| `created_at` | `timestamptz` | Auto set on insert |
| `updated_at` | `timestamptz` | Auto updated on rename |
| `is_deleted` | `boolean` | Soft delete — default `false` |

### Change to `scripts` Table

Add a nullable column:

```sql
ALTER TABLE scripts ADD COLUMN folder_id UUID REFERENCES folders(id) ON DELETE SET NULL;
```

`ON DELETE SET NULL` means: if the folder is deleted, the script's `folder_id` becomes `NULL` (script becomes "Unfiled") instead of being deleted.

### Updated TypeScript Types

- `Script` interface: add `folder_id: string | null`
- New `Folder` interface
- New `CreateFolderInput` type

---

## 7. MVP Feature Scope

### 7.1 Folder Sidebar / Panel

- A collapsible left sidebar (or top section) on the Script List page
- Shows: **All Scripts** + a list of user-created folders
- Active selection highlighted
- "New Folder" button at the bottom of the list
- Clicking a folder filters the main script list to that folder only
- Clicking "All Scripts" shows all non-deleted scripts

### 7.2 Create Folder

- Clicking "New Folder" opens an inline input (no modal needed)
- User types the folder name and presses Enter or clicks a check button
- Folder is saved to Supabase immediately
- Folder appears in the sidebar list

### 7.3 Drag Script → Folder (Assign)

- User drags a `ScriptCard` from the list onto a folder name in the sidebar
- On drop, the script's `folder_id` is updated in Supabase
- The script moves out of its current view if the user is in folder-filtered mode
- Visual feedback: folder highlights on drag-over

### 7.4 Rename Folder

- Double-click or click an edit icon on a folder name → inline text input
- Press Enter or click check to save
- Press Escape to cancel

### 7.5 Delete Folder

- Click a trash icon on a folder name → confirmation prompt (inline, not a full modal)
- On confirm: soft-delete the folder (`is_deleted = true`)
- Scripts that were in the folder become Unfiled (`folder_id = NULL` via `ON DELETE SET NULL`)

### 7.6 Script Assignment via Edit Form

- The script edit form gets a "Folder" dropdown (optional — shows "None / Unfiled" by default)
- User can reassign a script to a different folder while editing

---

## 8. UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│  Script Library                            [+ Add Script]    │  ← NavBar
├───────────────┬──────────────────────────────────────────────┤
│  📁 Folders   │  [Drop scripts here...]                      │
│               │  [🔍 Search...        ]                      │
│  All Scripts  │  [All] [T-SQL] [Python] ...                  │
│  ──────────── │                                              │
│  DB Maint (4) │  ┌──────────────────────────────────────┐   │
│  Reporting (2)│  │ Script title          [T-SQL]  [Copy] │   │
│  ETL Jobs (1) │  └──────────────────────────────────────┘   │
│  ──────────── │  ...                                         │
│  + New Folder │                                              │
└───────────────┴──────────────────────────────────────────────┘
```

**Sidebar width**: fixed ~200px, collapsible on small screens.

---

## 9. Drag-and-Drop Library

HTML5 native drag-and-drop (already used for file import in 7-1) is suitable for dragging **script cards onto folders** because:
- No complex sorting order needs to be maintained
- Target is a stationary folder name in the sidebar (not a reorderable list)

**No additional library needed.** Each `ScriptCard` gets `draggable={true}` and `onDragStart` handlers. Each folder item in the sidebar gets `onDragOver` and `onDrop` handlers.

This is different from the file import drag-and-drop (7-1), which handles files from the OS. Here we are dragging React elements within the page.

---

## 10. Technology Choices

| Concern | Approach |
|---------|----------|
| Folder storage | New Supabase `folders` table |
| Script-folder link | `scripts.folder_id` nullable FK |
| Drag-and-drop | Native HTML5 drag API (no library) |
| Sidebar state | `useState` in `ScriptList` or new `FolderSidebar` component |
| Folder CRUD | Supabase JS client from client components |

---

## 11. Affected Files

| File | Change Type |
|------|-------------|
| `supabase/schema.sql` | New `folders` table + `ALTER TABLE scripts ADD COLUMN folder_id` |
| `types/script.ts` | Add `folder_id` to `Script`; add `Folder` + `CreateFolderInput` types |
| `components/ScriptList.tsx` | Add `FolderSidebar` and folder-filter state |
| `components/FolderSidebar.tsx` | New — folder list, create/rename/delete, drop target |
| `components/ScriptCard.tsx` | Add `draggable` + `onDragStart` for folder assignment drag |
| `app/(app)/scripts/[id]/edit/page.tsx` | Add folder dropdown to edit form |
| `app/(app)/page.tsx` | Pass `folders` data from server to `ScriptList` |

---

## 12. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | User can create a new folder with a name | P0 |
| AC-02 | Folder appears in the sidebar immediately after creation | P0 |
| AC-03 | Clicking a folder filters the script list to only that folder's scripts | P0 |
| AC-04 | "All Scripts" shows every non-deleted script regardless of folder | P0 |
| AC-05 | User can drag a ScriptCard onto a folder; script is reassigned in DB | P0 |
| AC-06 | Dragged script disappears from the current folder view after drop (if in folder-filtered mode) | P0 |
| AC-07 | User can rename a folder inline | P1 |
| AC-08 | User can delete a folder; its scripts become "Unfiled" (not deleted) | P1 |
| AC-09 | Script edit form shows a folder dropdown for reassignment | P2 |
| AC-10 | Folder count badge in sidebar stays accurate | P1 |

---

## 13. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Nested folders | Parent-child folder hierarchy |
| Folder colours / icons | Visual distinction between folders |
| Multi-folder membership | Junction table `script_folders` |
| Folder sharing | Per-user access when auth is added |
| Folder ordering | Drag to reorder folder list |

---

## 14. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, data model, UI layout | This document |
| Design | DB schema SQL, component props, drag protocol, sidebar wireframe | `create-folders.design.md` |
| Do | Implement schema change, FolderSidebar, ScriptCard drag, folder CRUD | Working folder feature |
| Check | Gap analysis vs design | `create-folders.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `create-folders.report.md` |

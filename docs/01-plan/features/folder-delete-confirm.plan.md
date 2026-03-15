# Plan: Folder Delete Confirmation with Script Deletion Option

**Feature**: folder-delete-confirm
**Phase**: Plan
**Date**: 2026-03-14
**Status**: In Progress

---

## 1. Overview

When deleting a folder, the application should ask the user whether to also delete all scripts contained in that folder, or keep them (they will become "Unfiled"). This provides users with explicit control over whether deleting a folder also deletes its content.

---

## 2. Problem Statement

Currently, when a user deletes a folder, the folder is soft-deleted and all its scripts automatically become "Unfiled" (their `folder_id` is set to `NULL`). Users have no option to also delete the scripts in the folder if they want to remove both the folder and its contents.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | When clicking delete on a folder, show a confirmation with two options |
| P0 | Option 1: "Delete folder only" — scripts become Unfiled |
| P0 | Option 2: "Delete folder and all scripts" — folder + scripts are deleted |
| P0 | Scripts deleted via this option use soft delete (`is_deleted = true`) |
| P0 | Confirmation UI is inline (no full modal needed) |
| P1 | Default selection is safer option ("Delete folder only") |

---

## 4. Non-Goals (MVP)

- No undo functionality for folder/script deletion
- No "move to another folder" option (too complex for inline UI)
- No batch deletion of multiple folders at once
- No folder deletion history/audit log

---

## 5. Key Design Decision: Two-Choice Confirmation

When user clicks trash icon on a folder, show an inline confirmation with two buttons:

```
Delete folder "Database Maintenance"?

  [Delete folder only]  [Delete folder and scripts]
```

**"Delete folder only" (default):**
- Set `folders.is_deleted = true`
- Set `scripts.folder_id = NULL` for all scripts in that folder
- Result: folder gone, scripts still exist as "Unfiled"

**"Delete folder and scripts":**
- Set `folders.is_deleted = true`
- Set `scripts.is_deleted = true` for all scripts in that folder
- Result: folder + all its scripts are hidden from UI

This matches the existing delete behavior pattern (soft delete) and gives users clear choice.

---

## 6. Data Model

No schema changes required. Existing columns support this feature:

| Table | Column | Usage |
|-------|----------|---------|
| `folders` | `is_deleted` | Set to `true` in both options |
| `scripts` | `folder_id` | Set to `NULL` in "folder only" option |
| `scripts` | `is_deleted` | Set to `true` only in "delete all" option |

---

## 7. MVP Feature Scope

### 7.1 Delete Confirmation UI

- When user clicks trash icon on a folder row, show inline confirmation
- Two button options instead of single "Yes" / "No"
- Option labels are clear: "Delete folder only" / "Delete folder and scripts"

### 7.2 "Delete folder only" Behavior

- Soft-delete folder record (`is_deleted = true`)
- Update all scripts with that `folder_id` to `folder_id = NULL`
- Scripts become visible in "All Scripts" and appear as "Unfiled"
- Folder disappears from sidebar
- If deleted folder was selected, fall back to "All Scripts" view

### 7.3 "Delete folder and scripts" Behavior

- Soft-delete folder record (`is_deleted = true`)
- Soft-delete all scripts with that `folder_id` (`is_deleted = true`)
- Folder + all scripts disappear from UI
- If deleted folder was selected, fall back to "All Scripts" view

### 7.4 Error Handling

- If Supabase update fails, show error and keep confirmation open
- Allow user to retry or cancel
- Use `await` properly for both folder and script updates

---

## 8. UI Layout

Inline confirmation within folder row (replaces current delete confirmation):

```
┌────────────────────────────────────────────┐
│ [All Scripts] (15)                  │  ← Unchanged
│ ───────────────────────────────────────  │
│ Database Maintenance                     │  ← After clicking trash icon:
│   ┌──────────────────────────────────┐  │
│   │ Delete folder?                   │  │
│   │                                │  │
│   │ [Delete folder only]   [Delete│  │  │  ← Two options, not Yes/No
│   │  folder and scripts]            │  │
│   │                                │  │
│   │        [Cancel]                 │  │
│   └──────────────────────────────────┘  │
└────────────────────────────────────────────┘
```

**Visual feedback:**
- "Delete folder only" button: blue/neutral color (default selected)
- "Delete folder and scripts" button: red/orange (destructive action)
- Both buttons same width for balance

---

## 9. Technology Choices

| Concern | Approach |
|---------|----------|
| Confirmation UI | Inline within `FolderSidebar.tsx` (no new modal component) |
| State management | Add `deleteOption?: 'folder-only' | 'folder-and-scripts'` state |
| Supabase operations | Sequential `await` updates (folder first, then scripts if needed) |
| Transaction safety | For MVP, sequential updates acceptable; can add transaction later |

---

## 10. Affected Files

| File | Change Type |
|------|-------------|
| `components/FolderSidebar.tsx` | Add delete option state, update `confirmDelete` function, new UI for two-choice confirmation |
| `lib/supabase.ts` | Optional: Add helper function for bulk script soft-delete (can inline in component for MVP) |

---

## 11. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | Clicking trash icon shows two-option inline confirmation | P0 |
| AC-02 | "Delete folder only" option is default (highlighted) | P0 |
| AC-03 | "Delete folder only" soft-deletes folder and unfiles its scripts | P0 |
| AC-04 | "Delete folder and scripts" soft-deletes both folder and its scripts | P0 |
| AC-05 | After "Delete folder only", scripts appear in "All Scripts" view | P0 |
| AC-06 | After "Delete folder and scripts", scripts are hidden from all views | P0 |
| AC-07 | If deleted folder was selected, view falls back to "All Scripts" | P0 |
| AC-08 | Error messages shown if Supabase updates fail | P1 |
| AC-09 | Cancel button closes confirmation without changes | P1 |

---

## 12. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, UI flow, acceptance criteria | This document |
| Design | Component state flow, confirmation layout, Supabase update sequence | `folder-delete-confirm.design.md` |
| Do | Implement two-choice confirmation, option handling, bulk script delete | Updated `FolderSidebar.tsx` |
| Check | Gap analysis vs design | `folder-delete-confirm.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `folder-delete-confirm.report.md` |

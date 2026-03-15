# Plan: Drag and Drop OS Folder Import

**Feature**: drag-drop-folder
**Phase**: Plan
**Date**: 2026-03-13
**Status**: In Progress

---

## 1. Overview

Allow users to drag and drop an OS filesystem folder onto the Script Library application. The app automatically creates a matching virtual folder (from `create-folders`), then processes every script file inside that OS folder using the file import logic (from `drag-drop-import`). If a virtual folder with the same name already exists, the scripts are merged into it rather than creating a duplicate folder.

---

## 2. Problem Statement

Users often have existing collections of scripts organised in OS folders (e.g. `C:\Scripts\DatabaseMaintenance\`). Importing these one-by-one — or even via multi-file drag-and-drop — loses the folder structure. This feature lets users drag an entire OS folder and have the app reconstruct the folder hierarchy automatically.

---

## 3. Relationship to Other Features

| Feature | Role in this feature |
|---------|----------------------|
| `drag-drop-import` (7-1) | Provides per-file reading logic; reused here for every file inside the dropped folder |
| `create-folders` (7-2) | Provides virtual folder creation and the `folders` table; reused to create/find the matching folder |

This feature is an **orchestrator** that composes the two prerequisite features. Both must be implemented before this feature can be built.

---

## 4. Goals

| Priority | Goal |
|----------|------|
| P0 | User can drag an OS folder onto the app drop zone |
| P0 | App automatically creates a virtual folder with the same name as the OS folder |
| P0 | All script files inside the OS folder are queued for import (same flow as 7-1) |
| P0 | If a virtual folder with the same name already exists, new scripts are merged into it (no duplicate folder) |
| P0 | Each imported script is automatically assigned to the created/matched folder |
| P1 | Visual feedback shows folder name and file count before import begins |
| P1 | User can review and complete metadata for each file (same stepper as 7-1) |
| P2 | Non-script files inside the OS folder are skipped with a non-blocking warning |

---

## 5. Non-Goals (MVP)

- No recursive sub-folder support (only the top-level folder's direct files are imported)
- No merging of sub-folders into nested virtual folders (flat folder list only, per `create-folders` design)
- No cloud storage or network share drag-and-drop (local filesystem only)
- No automatic bulk-save without user confirmation (user still steps through each file)
- No binary file import

---

## 6. Prerequisites

Before implementation can begin, the following features must be complete:

1. **`drag-drop-import` (7-1)** — `DropZone.tsx`, `FileImportQueue.tsx`, `ScriptForm` pre-fill props
2. **`create-folders` (7-2)** — `folders` Supabase table, `FolderSidebar.tsx`, folder CRUD API

---

## 7. User Flow

```
User drags an OS folder onto the app
        ↓
DropZone detects a DataTransferItem of kind "file" with webkitGetAsEntry() returning a directory
        ↓
App reads the folder name and all direct child files (FileSystemDirectoryEntry.createReader)
        ↓
App checks: does a virtual folder with this name already exist?
  YES → use existing folder (no new folder created)
  NO  → create a new virtual folder via Supabase insert
        ↓
Non-script files (binary/unsupported) are filtered out with a warning
        ↓
Remaining files are queued (same FileImportQueue as 7-1)
  → each file gets: script_type detected, content read, title pre-filled
  → each file is pre-assigned to the matched/created folder
        ↓
Confirmation banner: "Folder 'DatabaseMaintenance' — 5 scripts ready to import"
        ↓
User steps through each file (same Save & Next / Skip stepper as 7-1)
        ↓
After all files are processed → user is returned to Script List, with the new folder selected
```

---

## 8. Folder Name Collision Behaviour

| Situation | Behaviour |
|-----------|-----------|
| No virtual folder with this name | Create new virtual folder, then import files |
| Virtual folder with same name exists | Reuse existing folder, import files into it |
| Duplicate scripts (same title) within the folder | Not detected at MVP — user can handle duplicates manually |

---

## 9. MVP Feature Scope

### 9.1 Extended Drop Zone

- The existing `DropZone.tsx` (from 7-1) is extended to also accept **directory drops**
- Detection method: `DataTransferItem.webkitGetAsEntry()` — returns a `FileSystemDirectoryEntry` for folders
- If a directory is detected, the folder import flow is triggered instead of the file import flow
- If a mix of files and folders is dropped, process each independently (files → 7-1 flow, folders → this flow)

### 9.2 Folder Entry Reader

- New utility: `readFolderEntries(entry: FileSystemDirectoryEntry): Promise<File[]>`
- Reads only direct children (non-recursive for MVP)
- Filters to text-based script files using the same extension list as 7-1
- Returns `File[]` to feed into the existing `FileImportQueue`

### 9.3 Folder Match / Create

- Before queuing files, call Supabase to check if a folder with the same name exists
- If found: use its `id` as `folder_id` for all imported scripts
- If not found: insert a new row into `folders`, use the returned `id`

### 9.4 Pre-Assignment of Folder

- All scripts queued from this folder import are pre-assigned `folder_id` before the stepper opens
- The `ScriptForm` shows the folder assignment as a read-only field (user can change it in the form if needed)

### 9.5 Confirmation Banner

- Before the stepper opens, show a non-blocking banner:
  - `"Folder 'DatabaseMaintenance' — 5 scripts ready to import (2 files skipped)"`
- User can proceed or cancel

---

## 10. Component Plan

| Component / Utility | Change Type | Description |
|---------------------|-------------|-------------|
| `components/DropZone.tsx` | Extend | Add directory detection via `webkitGetAsEntry()`; dispatch to folder import flow |
| `lib/folderReader.ts` | New | `readFolderEntries()` utility; reads `FileSystemDirectoryEntry` children as `File[]` |
| `lib/folderImport.ts` | New | Orchestrates: read entries → match/create virtual folder → queue files |
| `components/FileImportQueue.tsx` | Extend | Accept optional `preAssignedFolderId` prop; pass to each `ScriptForm` |
| `components/ScriptForm.tsx` | Extend | Show folder assignment field (pre-filled, editable) |

**Reuse**: `FileImportQueue.tsx` stepper and `ScriptForm.tsx` pre-fill props from 7-1 are reused with minimal changes.

---

## 11. Technology Choices

| Concern | Approach |
|---------|----------|
| Folder detection | `DataTransferItem.webkitGetAsEntry()` — widely supported in modern browsers |
| Directory reading | `FileSystemDirectoryEntry.createReader().readEntries()` — no library needed |
| Folder match/create | Supabase JS client — query `folders` table by name, then insert if not found |
| State management | Extend existing `useState` in `FileImportQueue` — no new state library |

**Browser compatibility note**: `webkitGetAsEntry` is supported in all modern browsers (Chrome, Firefox, Edge, Safari). The `webkit` prefix is historical; no polyfill is needed.

---

## 12. Affected Files

| File | Change Type |
|------|-------------|
| `components/DropZone.tsx` | Extend — add directory drop detection |
| `lib/folderReader.ts` | New — utility to read folder entries |
| `lib/folderImport.ts` | New — orchestrate folder match/create and file queue |
| `components/FileImportQueue.tsx` | Extend — accept `preAssignedFolderId` prop |
| `components/ScriptForm.tsx` | Extend — show pre-assigned folder field |

---

## 13. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | User can drag an OS folder onto the drop zone and trigger the folder import flow | P0 |
| AC-02 | A virtual folder with the same name as the OS folder is created in Supabase | P0 |
| AC-03 | If a virtual folder with the same name already exists, no duplicate is created | P0 |
| AC-04 | All script files in the OS folder are queued for import with script_type auto-detected | P0 |
| AC-05 | Each queued script is pre-assigned the matched/created folder_id | P0 |
| AC-06 | Confirmation banner shows folder name and file count before the stepper opens | P1 |
| AC-07 | User steps through each file and can edit metadata before saving | P1 |
| AC-08 | Non-script files are skipped with a non-blocking warning message | P1 |
| AC-09 | After import completes, the Script List is shown with the new/matched folder selected | P1 |
| AC-10 | Mixed drop (files + folders) processes each correctly without error | P2 |
| AC-11 | Sub-folders inside the dropped folder are ignored for MVP (no recursion) | P0 |
| AC-12 | Existing 7-1 file drop and 7-2 folder management flows are not broken | P0 |

---

## 14. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Recursive sub-folder import | Map OS sub-folders to nested virtual folders (requires nested folder support) |
| Bulk save without stepper | Import all files with auto-detected values; allow editing after |
| Duplicate script detection | Warn if a script with the same title already exists in the target folder |
| Progress indicator | Show import progress bar for large folders |

---

## 15. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, user flow, component plan | This document |
| Design | API contracts, state diagram, drop event handling spec, folder match logic | `drag-drop-folder.design.md` |
| Do | Extend DropZone, implement folderReader/folderImport, extend FileImportQueue | Working folder drag-and-drop |
| Check | Gap analysis vs design | `drag-drop-folder.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `drag-drop-folder.report.md` |

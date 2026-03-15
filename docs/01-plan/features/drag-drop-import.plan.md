# Plan: Drag and Drop Script Import

**Feature**: drag-drop-import
**Phase**: Plan
**Date**: 2026-03-13
**Status**: In Progress

---

## 1. Overview

Allow users to drag and drop one or more script files directly into the Script Library application. On drop, the app automatically detects the script type from the file extension, reads the file content, and opens a form for the user to complete the remaining metadata (title, purpose, note, tags) before saving.

---

## 2. Problem Statement

Currently, adding a script requires the user to manually open the Create Script form, paste their script content, select the script type, and fill in all fields. Users who already have script files on disk must copy-paste content manually. A drag-and-drop import flow removes this friction and accelerates script ingestion.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | User can drag one or more script files onto the app and have them imported |
| P0 | Script type is auto-detected from file extension (.sql, .py, .ps1, .sh, etc.) |
| P0 | File content is auto-populated into the `full_script` field |
| P0 | User can review and complete metadata (title, purpose, note, tags) before saving |
| P1 | Multiple files dropped simultaneously open a multi-step form or queued workflow |
| P2 | Visual drag-over feedback (highlighted drop zone) |

---

## 4. Non-Goals (This Feature)

- No cloud/URL import (only local file drag-and-drop)
- No auto-save without user confirmation (user must always complete metadata first)
- No recursive folder drag-and-drop (flat files only)
- No binary file support (text-based scripts only)

---

## 5. Extension → Script Type Mapping

| File Extension | Detected `script_type` |
|----------------|------------------------|
| `.sql` | `T-SQL` (default; user can change to PL/SQL) |
| `.py` | `Python` |
| `.ps1` | `PowerShell` |
| `.sh`, `.bash` | `Bash` |
| Anything else | `Other` |

**Note**: `.sql` is ambiguous (could be T-SQL or PL/SQL). The app will default to `T-SQL` and the user can adjust in the metadata form before saving.

---

## 6. User Flow

```
User drags file(s) onto the app
        ↓
Drop zone highlights on dragover
        ↓
Files are read client-side (FileReader API)
        ↓
For each file:
  - extract filename (→ suggested title)
  - detect extension (→ script_type)
  - read text content (→ full_script)
        ↓
If single file → open Create Script form pre-filled with detected values
If multiple files → queue all files; user steps through each one
        ↓
User completes/edits: title, script_type, purpose, note, tags
        ↓
User clicks Save → script inserted into Supabase
        ↓
Navigate to script detail page (or next file in queue)
```

---

## 7. MVP Feature Scope

### 7.1 Drop Zone

- Drop zone is available on the Script List page (`/`)
- Visual highlight when files are dragged over the page
- Accepts only text-based files (`.sql`, `.py`, `.ps1`, `.sh`, `.bash`, and other text files)
- Warns user (non-blocking) if a file appears to be binary

### 7.2 Single File Import

- Opens the existing Create Script form (`/scripts/new`) with fields pre-filled:
  - `full_script` ← file contents
  - `script_type` ← detected from extension
  - `title` ← filename without extension (editable)
- User reviews/edits and saves normally

### 7.3 Multiple File Import

- After drop, app shows a queue indicator: "3 files ready to import"
- User steps through each file one-by-one using a stepper/wizard
- Each step shows the pre-filled form for one file
- "Save & Next" saves current script and advances to next file
- "Skip" skips the current file without saving
- After all files are processed, user is returned to the Script List

### 7.4 Drop Zone UI States

| State | Visual |
|-------|--------|
| Default | Subtle dashed border or hint text on list page |
| Drag Over | Highlighted border + "Drop scripts here" overlay |
| Processing | Loading spinner |
| Error | Red border + error message (e.g., "File could not be read") |

---

## 8. Component Plan

| Component | Description |
|-----------|-------------|
| `DropZone.tsx` | Wraps the Script List page; handles `dragover`, `dragleave`, `drop` events |
| `FileImportQueue.tsx` | Manages multi-file state; tracks current file index and queue |
| `FileImportForm.tsx` | Pre-filled variant of `ScriptForm.tsx` for a single dropped file |

**Reuse**: The existing `ScriptForm.tsx` should be extended to accept pre-filled props rather than creating a separate form from scratch.

---

## 9. Technology Choices

| Concern | Approach |
|---------|----------|
| File reading | Browser `FileReader` API (no extra library needed) |
| Drag events | Native HTML5 drag-and-drop events (`dragover`, `drop`) |
| Extension parsing | Simple string split on filename — no extra dependency |
| State management | React `useState` in `FileImportQueue` — no Redux/Zustand needed for MVP |

---

## 10. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | User can drag a single `.py` file onto the list page and see a pre-filled form with `script_type = Python` and content populated | P0 |
| AC-02 | User can drag a `.sql` file and see `script_type = T-SQL` (editable) | P0 |
| AC-03 | User can drag multiple files; app queues them and steps through each | P1 |
| AC-04 | Drop zone shows visual highlight on drag-over | P0 |
| AC-05 | File content is fully loaded into the `full_script` field | P0 |
| AC-06 | Filename (without extension) is pre-filled as the title (editable) | P0 |
| AC-07 | User must explicitly save each file (no auto-save) | P0 |
| AC-08 | Unsupported file types show a non-blocking warning; `script_type` defaults to `Other` | P1 |
| AC-09 | Existing Create/Edit flows are not broken by this addition | P0 |

---

## 11. Affected Files

| File | Change Type |
|------|-------------|
| `app/page.tsx` | Add `DropZone` wrapper around the Script List |
| `components/DropZone.tsx` | New — handles drag-and-drop events and file reading |
| `components/FileImportQueue.tsx` | New — multi-file queue state management |
| `components/ScriptForm.tsx` | Extend to accept optional `initialValues` prop for pre-filling |

---

## 12. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Folder drag-and-drop | Import all scripts from a dragged folder |
| Smart T-SQL vs PL/SQL detection | Parse SQL content for syntax hints to disambiguate |
| Batch save (save all without stepping) | One-click import all with detected values, edit later |
| Duplicate detection | Warn if a script with the same title/content already exists |

---

## 13. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, user flow, component plan | This document |
| Design | Component wireframes, props API, state diagram | `drag-drop-import.design.md` |
| Do | Implement DropZone, FileImportQueue, extend ScriptForm | Working drag-and-drop flow |
| Check | Gap analysis vs design | `drag-drop-import.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `drag-drop-import.report.md` |

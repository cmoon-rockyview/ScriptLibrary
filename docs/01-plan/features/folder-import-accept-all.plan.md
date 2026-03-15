# Plan: Folder Import — Accept All at Once

**Feature**: folder-import-accept-all
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-8

---

## 1. Overview

When a user drops an OS folder to import scripts, the current `FileImportQueue` requires them to step through each file one-by-one, reviewing and saving each script individually. This feature adds an **"Accept All"** option that bulk-saves every file in the queue using its auto-detected values, so the user can import a large folder in one click without reviewing each file.

---

## 2. Problem Statement

Dropping a folder with 20 scripts currently demands 20 separate "Save & Next" clicks, one per file. For users who trust the auto-detected script type and just want their files in the library quickly, this is unnecessary friction. An "Accept All" path lets them bulk-import and clean up metadata later.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | "Accept All" button in `FileImportQueue` bulk-saves every file in the queue |
| P0 | Each script is saved with auto-detected `script_type`, `title` (filename), `full_script` (content), `folder_id`, and pre-filled folder tag |
| P0 | A progress indicator shows how many files have been saved vs. total |
| P0 | After all saves complete, the modal closes and the page refreshes |
| P1 | If any individual save fails, the error is reported per-file and the rest continue |
| P2 | User sees a summary after bulk-save: "18 saved, 2 failed" |

---

## 4. Non-Goals

- No option to bulk-edit metadata before accepting (the point is zero-friction import)
- No partial Accept All (select which files to accept — use Skip per file for that)
- No changes to the single-file step-through flow (it remains as-is)
- No undo / rollback after Accept All (scripts can be deleted individually afterwards)

---

## 5. User Flow

```
FileImportQueue modal opens with N files
        ↓
Modal header shows:
  "File 1 of N"  |  [step dots]  |  [Accept All]  ←── NEW BUTTON
        ↓
User clicks "Accept All"
        ↓
Modal switches to a bulk-save progress view:
  "Saving scripts…  3 / 12"
        ↓
Each file is inserted into Supabase in sequence (or parallel — see §6)
        ↓
Progress counter increments for each save
        ↓
On completion:
  If all succeeded → show "12 scripts imported" for 1.5 s → close modal
  If some failed  → show "10 saved, 2 failed" + list of failed filenames → [Close] button
```

---

## 6. Key Design Decision: Sequential vs. Parallel Saves

| Option | Approach | Pros | Cons |
|--------|----------|------|------|
| A | Sequential (`for...of` loop, `await` each insert) | Easy progress tracking; errors don't block each other | Slower for large folders |
| B | Parallel (`Promise.all`) | Fast | No incremental progress; one failure may mask others |
| C | Chunked parallel (batches of 5) | Balance of speed and progress | More complex |

**Chosen: Option A (Sequential)** for MVP.

Reasons:
- Large folders (50+ files) are uncommon — sequential is fast enough
- Users get real-time progress feedback (1 / 12, 2 / 12, …) which feels responsive
- Per-file error isolation is trivial — simply log and continue
- Easiest to implement and reason about; can be parallelised post-MVP if needed

---

## 7. MVP Feature Scope

### 7.1 "Accept All" Button

- Appears in the `FileImportQueue` modal header when `queue.length > 1`
- Hidden for single-file imports (no value added)
- Disabled while a single-file save (`isSubmitting`) is in progress

### 7.2 Bulk Save Progress View

Once Accept All starts, the modal body is replaced with a progress panel:

```
┌─────────────────────────────────────────────────┐
│ Importing scripts…                               │
│                                                  │
│   ████████████░░░░░░░░  8 / 12                  │
│                                                  │
│   audit_logins.sql      ✓                        │
│   etl_daily.sql         ✓                        │
│   refresh_mv.sql        ✓  ...                   │
└─────────────────────────────────────────────────┘
```

- Progress bar or numeric counter
- Scrollable per-file status list (✓ saved / ✗ failed)
- No skip / cancel during bulk save (keep it simple for MVP)

### 7.3 Completion State

| Outcome | Display |
|---------|---------|
| All saved | "12 scripts imported successfully" → auto-close after 1.5 s |
| Partial failure | "10 saved, 2 failed" + list of failed filenames → [Close] button |
| Total failure | "Import failed — no scripts were saved" → [Close] button |

### 7.4 Default Values Used for Each File

| Field | Value |
|-------|-------|
| `title` | filename without extension |
| `script_type` | auto-detected from extension |
| `full_script` | file text content |
| `purpose` | `null` |
| `note` | `null` |
| `tags` | `[folderName.toLowerCase()]` if folder import, else `[]` |
| `folder_id` | `preAssignedFolderId` if folder import, else `null` |
| `created_by` / `updated_by` | `DEFAULT_USER` |
| `version_no` | `1` |

---

## 8. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FileImportQueue.tsx` | Modify | Add `handleAcceptAll()` function, bulk-save state, and progress UI |

No other files need to change. The existing `handleSave` logic can be extracted to a shared `saveScript()` helper inside the component and reused by both the single-file flow and `handleAcceptAll`.

---

## 9. State additions to FileImportQueue

```typescript
// Bulk-save mode state
const [isBulkSaving, setIsBulkSaving] = useState(false);
const [bulkProgress, setBulkProgress] = useState(0);          // files saved so far
const [bulkErrors, setBulkErrors] = useState<string[]>([]);   // filenames that failed
const [bulkDone, setBulkDone] = useState(false);
```

The existing `isSubmitting` / `saveError` state is unchanged and still drives the single-file flow.

---

## 10. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | "Accept All" button is visible in the modal header when queue has ≥ 2 files | P0 |
| AC-02 | Clicking "Accept All" bulk-saves all files with auto-detected values | P0 |
| AC-03 | A progress indicator shows how many files have been saved (e.g. "5 / 12") | P0 |
| AC-04 | After all files are saved successfully, the modal closes and the page refreshes | P0 |
| AC-05 | If a file fails to save, the error is logged per-file and saving continues | P1 |
| AC-06 | A final summary shows how many succeeded and how many failed | P1 |
| AC-07 | The single-file step-through flow is unaffected | P0 |
| AC-08 | "Accept All" is hidden for single-file imports | P1 |
| AC-09 | Each bulk-saved script has the folder name pre-applied as a tag (consistent with § 7-7) | P0 |

---

## 11. Relationship to Other Features

| Feature | Relationship |
|---------|-------------|
| § 7-1 drag-drop-import | Provides `FileImportQueue` — this feature extends it |
| § 7-3 drag-drop-folder | Provides `preAssignedFolderId` / `preAssignedFolderName` — used by Accept All |
| § 7-7 folder-import-tag | Pre-fills folder name as tag — also applied in Accept All bulk saves |
| § 7-9 drag-script-to-folder | **Already implemented** — no plan/design needed |

---

## 12. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Parallel saves | Switch from sequential to chunked-parallel for large folders |
| Selective accept | Checkbox per file to choose which ones to bulk-save |
| Metadata edit before bulk-save | Brief review step before committing all |
| Cancel during bulk-save | Allow aborting mid-import |

---

## 13. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and implementation approach | This document |
| Design | Exact state additions, UI layout, code change in `FileImportQueue.tsx` | `folder-import-accept-all.design.md` |
| Do | Implement `handleAcceptAll`, progress UI, completion state | Updated `FileImportQueue.tsx` |
| Check | Gap analysis | `folder-import-accept-all.analysis.md` |
| Report | Completion report | `folder-import-accept-all.report.md` |

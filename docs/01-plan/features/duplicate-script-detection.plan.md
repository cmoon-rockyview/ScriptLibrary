# Plan: Duplicate Script Detection on Import

**Feature**: duplicate-script-detection
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-13

---

## 1. Overview

When the user imports scripts (via file drag-drop or folder drag-drop), if a script
with the same title already exists in the target folder, the app must ask whether to
**overwrite** the existing script or **keep** the existing one (skip the import).

---

## 2. Problem Statement

Currently, dragging and dropping a folder or files always inserts new script records
without checking for duplicates. If the user drops the same folder twice, every script
is duplicated in the database. There is no warning and no way to prevent this without
manually deleting the extras afterward.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Before saving a script in `FileImportQueue`, check if a script with the same `title` exists in the same `folder_id` |
| P0 | If a duplicate is found, present the user with a choice: Overwrite or Skip |
| P0 | Overwrite: update the existing script's `full_script`, `script_type`, and `updated_at` fields |
| P0 | Skip: leave the existing script untouched and move to the next file |
| P1 | The duplicate prompt shows the existing script's title and version for context |
| P1 | "Accept All" bulk-save also performs duplicate checking per file |
| P2 | "Apply to all" checkbox: apply the same choice (overwrite/skip) to all remaining duplicates in this import batch |

---

## 4. Non-Goals

- No content-based deduplication (only title + folder match is checked)
- No merge of metadata fields (purpose, note, tags) from old and new versions
- No global deduplication across all folders (only within the target folder)
- No retroactive duplicate cleanup of existing data

---

## 5. Duplicate Definition

A duplicate is: **an existing non-deleted script with the same `title` (case-insensitive) in the same `folder_id`.**

```
isDuplicate = existing scripts where:
  LOWER(title) = LOWER(importedFile.suggestedTitle)
  AND folder_id = preAssignedFolderId (or null if no folder)
  AND is_deleted = false
```

**Why title only (not content)?**
- Content comparison is expensive and unreliable (whitespace, line endings differ)
- Title is the user's primary identifier for a script
- False positives (same title, different content) are rare and recoverable

---

## 6. User Flow

### Single-file flow (step-through)

```
User is on File 3 of 5 in FileImportQueue
        ↓
User clicks "Save & Next"
        ↓
App checks: does "audit_logins" already exist in folder "Finance"?
        ↓  YES — duplicate found
Inline prompt appears below the form:
  ⚠️ "audit_logins" already exists in this folder (v2).
     [Overwrite]  [Skip]
        ↓
User clicks "Overwrite"
        ↓
Existing script is updated (full_script, script_type, version_no++)
App advances to file 4
```

### Accept All flow (bulk)

```
User clicks "Accept All (12)"
        ↓
For each file in queue:
  Check for duplicate
  If no duplicate → insert as normal
  If duplicate found and no standing choice:
    → Pause bulk save
    → Show duplicate prompt
    → User picks Overwrite / Skip / (optionally: Apply to all remaining)
  If duplicate found and standing choice exists (from "Apply to all"):
    → Apply choice silently
        ↓
Continue with next file
```

---

## 7. MVP Feature Scope

### 7.1 Duplicate Check Query

Performed in `FileImportQueue` just before the Supabase `insert` call.

```typescript
async function checkDuplicate(title: string, folderId: string | null | undefined): Promise<Script | null> {
  const { data } = await supabase
    .from('scripts')
    .select('id, title, version_no')
    .eq('is_deleted', false)
    .ilike('title', title)          // case-insensitive match
    .eq('folder_id', folderId ?? null)  // null = Unfiled
    .maybeSingle();
  return data ?? null;
}
```

### 7.2 Overwrite Action

Updates the existing script record rather than inserting a new one:

```typescript
await supabase.from('scripts').update({
  full_script: newContent,
  script_type: newType,
  updated_by:  DEFAULT_USER,
  version_no:  existingScript.version_no + 1,
}).eq('id', existingScript.id);
```

### 7.3 Duplicate Prompt UI (single-file flow)

Shown inline in the `FileImportQueue` footer area when a duplicate is detected after
the user clicks "Save & Next". The form remains visible so the user can see what they
are about to overwrite.

```
┌─────────────────────────────────────────────────────────┐
│  ⚠️  "audit_logins" already exists in this folder (v2). │
│  What would you like to do?                             │
│                                                         │
│  [Overwrite (update to v3)]    [Skip (keep existing)]   │
└─────────────────────────────────────────────────────────┘
```

### 7.4 Duplicate Prompt UI (Accept All / bulk flow)

Bulk save pauses when a duplicate is encountered. A modal overlay (or inline panel
replacing the progress bar) shows:

```
┌─────────────────────────────────────────────────────────┐
│  ⚠️  Duplicate found                                    │
│                                                         │
│  "audit_logins" already exists in folder "Finance" (v2) │
│                                                         │
│  [Overwrite]  [Skip]                                    │
│                                                         │
│  [ ] Apply this choice to all remaining duplicates      │
└─────────────────────────────────────────────────────────┘
```

### 7.5 New State in FileImportQueue

```typescript
// Single-file flow: holds the detected duplicate while user decides
const [duplicateFound, setDuplicateFound] = useState<{ id: string; version_no: number } | null>(null);

// Accept All flow: standing choice for remaining duplicates
type DuplicateChoice = 'overwrite' | 'skip' | null;
const [bulkDuplicateChoice, setBulkDuplicateChoice] = useState<DuplicateChoice>(null);
```

---

## 8. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FileImportQueue.tsx` | Modify | Add `checkDuplicate()`, duplicate state, prompt UI for both single and bulk flows |

No other files change. No schema changes required — `ilike` query works on the existing `scripts.title` column.

---

## 9. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | When saving a file whose title matches an existing script in the same folder, a duplicate prompt is shown | P0 |
| AC-02 | Choosing "Overwrite" updates the existing script and increments its version | P0 |
| AC-03 | Choosing "Skip" leaves the existing script untouched and advances to the next file | P0 |
| AC-04 | No duplicate prompt is shown when the title is unique in the target folder | P0 |
| AC-05 | Accept All bulk-save also checks for duplicates per file | P1 |
| AC-06 | "Apply to all" in bulk mode applies the same choice to remaining duplicates silently | P2 |
| AC-07 | Duplicate check is case-insensitive | P0 |
| AC-08 | Existing single-file step-through save flow is unaffected when no duplicate found | P0 |

---

## 10. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and detection strategy | This document |
| Design | Exact query, state, and UI changes in `FileImportQueue.tsx` | `duplicate-script-detection.design.md` |
| Do | Implement duplicate check, prompt UI, overwrite/skip handlers | Updated `FileImportQueue.tsx` |
| Check | Gap analysis | `duplicate-script-detection.analysis.md` |
| Report | Completion report | `duplicate-script-detection.report.md` |

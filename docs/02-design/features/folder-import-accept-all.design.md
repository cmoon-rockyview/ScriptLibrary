# Design: Folder Import — Accept All at Once

**Feature**: folder-import-accept-all
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Source**: Plan `docs/01-plan/features/folder-import-accept-all.plan.md`

---

## 1. Affected File

**One file only**: `components/FileImportQueue.tsx`

No other files change. No new components, no new lib functions, no schema changes.

---

## 2. State Changes

### 2.1 New state variables (add after existing `saveError` declaration)

```typescript
// ── Bulk-save state ───────────────────────────────────────────────────────
// isBulkSaving  — true while Accept All is running (hides normal form UI)
// bulkProgress  — number of files successfully saved so far
// bulkErrors    — filenames that failed to save (empty = all OK)
// bulkDone      — true after all files have been attempted (success or fail)
const [isBulkSaving,  setIsBulkSaving]  = useState(false);
const [bulkProgress,  setBulkProgress]  = useState(0);
const [bulkErrors,    setBulkErrors]    = useState<string[]>([]);
const [bulkDone,      setBulkDone]      = useState(false);
```

### 2.2 Extracted helper: `saveScript`

The existing `handleSave` body contains the Supabase insert logic. Extract it into a
shared private helper so both `handleSave` (single-file) and `handleAcceptAll` (bulk)
can call it without duplication.

```typescript
// ── Shared insert helper ──────────────────────────────────────────────────
// Inserts one script into Supabase.
// Returns null on success, or an error message string on failure.
async function saveScript(data: {
  title:       string;
  script_type: string;
  full_script: string | null;
  tags:        string[];
}): Promise<string | null> {
  try {
    const { error } = await supabase.from('scripts').insert({
      title:       data.title,
      script_type: data.script_type,
      full_script: data.full_script ?? null,
      task:        null,
      purpose:     null,
      note:        null,
      tags:        data.tags,
      folder_id:   preAssignedFolderId ?? null,
      created_by:  DEFAULT_USER,
      updated_by:  DEFAULT_USER,
      version_no:  1,
    });
    if (error) throw error;
    return null; // success
  } catch (err: unknown) {
    return err instanceof Error ? err.message : 'Unknown error';
  }
}
```

> **Note**: `task`, `purpose`, `note` are always `null` in Accept All mode
> (the user has not filled them in — they can edit the script later).
> `folder_id` always comes from `preAssignedFolderId` (bulk mode only
> makes sense in the folder-drop context).

### 2.3 Updated `handleSave` (single-file flow — unchanged behaviour)

After extraction, `handleSave` delegates to `saveScript` and handles its own
`isSubmitting` / `saveError` state as before:

```typescript
async function handleSave(data: CreateScriptInput) {
  setIsSubmitting(true);
  setSaveError(null);
  const errMsg = await saveScript({
    title:       data.title,
    script_type: data.script_type,
    full_script: data.full_script ?? null,
    tags:        data.tags ?? [],
  });
  if (errMsg) {
    setSaveError(`Could not save "${currentFile.filename}": ${errMsg}`);
  } else {
    advance();
  }
  setIsSubmitting(false);
}
```

### 2.4 New handler: `handleAcceptAll`

```typescript
// ── Accept All handler ────────────────────────────────────────────────────
// Bulk-saves every file in the queue using auto-detected values.
// Runs sequentially so each save is independent and errors are per-file.
async function handleAcceptAll() {
  setIsBulkSaving(true);
  setBulkProgress(0);
  setBulkErrors([]);
  setBulkDone(false);

  const errors: string[] = [];

  for (const file of queue) {
    // Build the folder tag the same way the single-file flow does
    const folderTag = preAssignedFolderName
      ? [preAssignedFolderName.trim().toLowerCase()]
      : [];

    const errMsg = await saveScript({
      title:       file.suggestedTitle,
      script_type: file.detectedType,
      full_script: file.content,
      tags:        folderTag,
    });

    if (errMsg) {
      errors.push(file.filename);
    }

    // Increment counter regardless of success/fail so the bar always moves
    setBulkProgress((prev) => prev + 1);
  }

  setBulkErrors(errors);
  setBulkDone(true);

  // Auto-close after 1.5 s only when everything succeeded
  if (errors.length === 0) {
    setTimeout(() => onComplete(), 1500);
  }
}
```

---

## 3. JSX Changes

### 3.1 "Accept All" button — add to modal header

Add alongside the step-dots in the existing header `<div>`. Button is only
rendered when `queue.length > 1` AND bulk-save has not started yet:

```tsx
{/* Accept All button — only for multi-file queues before bulk save starts */}
{totalFiles > 1 && !isBulkSaving && !bulkDone && (
  <button
    type="button"
    onClick={handleAcceptAll}
    disabled={isSubmitting}
    className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
  >
    Accept All ({totalFiles})
  </button>
)}
```

**Position**: right-hand side of the header row, between the step-dots and the
right edge of the header `<div className="flex items-center justify-between ...">`.

### 3.2 Bulk-save progress view — replaces form area

When `isBulkSaving || bulkDone` is true, replace the scrollable form area and footer
with the progress/completion panel. The header and folder banner remain visible.

```tsx
{/* ── Bulk-save progress / completion panel ───────────────────────────── */}
{(isBulkSaving || bulkDone) ? (
  <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 gap-4">

    {!bulkDone ? (
      /* ── In-progress state ── */
      <>
        <p className="text-sm font-medium text-slate-700">
          Saving scripts… {bulkProgress} / {totalFiles}
        </p>
        {/* Simple numeric progress bar */}
        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            className="bg-indigo-500 h-2 rounded-full transition-all duration-300"
            style={{ width: `${(bulkProgress / totalFiles) * 100}%` }}
          />
        </div>
        <p className="text-xs text-slate-400">Please wait…</p>
      </>
    ) : bulkErrors.length === 0 ? (
      /* ── All succeeded ── */
      <>
        <span className="text-3xl">✅</span>
        <p className="text-sm font-semibold text-slate-800">
          {totalFiles} script{totalFiles !== 1 ? 's' : ''} imported successfully
        </p>
        <p className="text-xs text-slate-400">Closing…</p>
      </>
    ) : (
      /* ── Partial or total failure ── */
      <>
        <span className="text-3xl">{bulkErrors.length === totalFiles ? '❌' : '⚠️'}</span>
        <p className="text-sm font-semibold text-slate-800">
          {bulkErrors.length === totalFiles
            ? 'Import failed — no scripts were saved'
            : `${totalFiles - bulkErrors.length} saved, ${bulkErrors.length} failed`}
        </p>
        {/* List of failed filenames */}
        <ul className="text-xs text-red-600 list-disc list-inside space-y-0.5 max-h-32 overflow-y-auto w-full">
          {bulkErrors.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onComplete}
          className="mt-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
        >
          Close
        </button>
      </>
    )}

  </div>
) : (
  /* ── Normal single-file form area (unchanged) ── */
  <>
    {/* existing file info strip, scrollable form, footer */}
  </>
)}
```

---

## 4. Full Modal Structure After Changes

```
┌─────────────────────────────────────────────────────────┐
│ HEADER                                                   │
│  "Import Script"                                        │
│  "File X of Y"  [● ● ○ ○]  [Accept All (12)]           │
├─────────────────────────────────────────────────────────┤
│ FOLDER BANNER (only for folder imports)                 │
│  📁 Saving to folder: Finance                           │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  IF isBulkSaving || bulkDone:                           │
│    → Progress / completion panel (§3.2)                 │
│                                                         │
│  ELSE (normal single-file flow):                        │
│    FILE INFO STRIP                                      │
│    ─────────────────────────────────                    │
│    SCROLLABLE FORM AREA                                 │
│    (ScriptForm with initialValues)                      │
│                                                         │
├─────────────────────────────────────────────────────────┤
│ FOOTER (only in normal flow)                            │
│  [error message]          [Skip / Skip & Close]         │
└─────────────────────────────────────────────────────────┘
```

---

## 5. Behaviour Matrix

| Scenario | Result |
|----------|--------|
| `queue.length === 1` | "Accept All" button hidden; normal single-file flow only |
| `queue.length > 1`, user clicks "Accept All" | Bulk save starts; form replaced by progress view |
| All saves succeed | Progress view → success state → auto-close after 1.5 s |
| Some saves fail | Progress view → warning state → manual [Close] button |
| All saves fail | Progress view → error state → manual [Close] button |
| User is stepping through files AND clicks "Accept All" | `isSubmitting` check disables button while a save is in-flight; otherwise starts bulk from full queue (not remaining queue) |

> **Design note**: Accept All always saves the **full `queue` array**, not just
> the remaining files from `currentIndex`. This is intentional — if the user
> has already saved files 1-3 manually and then clicks Accept All for file 4,
> files 1-3 would be inserted again. To prevent confusion, the button is only
> shown before any manual saves start (i.e., while `currentIndex === 0`).

### 5.1 Revised display condition for "Accept All" button

```tsx
{totalFiles > 1 && currentIndex === 0 && !isBulkSaving && !bulkDone && (
  <button ...>Accept All ({totalFiles})</button>
)}
```

Hiding the button after the first manual save (`currentIndex > 0`) removes the
ambiguity entirely.

---

## 6. Tag Consistency with § 7-7

`handleAcceptAll` applies the exact same tag logic as the single-file path in
the existing `ScriptForm` initialValues block:

```typescript
// Single-file path (existing code):
tags: preAssignedFolderName
  ? [preAssignedFolderName.trim().toLowerCase()]
  : [],

// Accept All path (new handleAcceptAll):
const folderTag = preAssignedFolderName
  ? [preAssignedFolderName.trim().toLowerCase()]
  : [];
```

Both produce identical tag arrays — the folder tag behaviour is consistent
regardless of which import path the user chooses.

---

## 7. Acceptance Criteria Traceability

| AC | Covered by |
|----|-----------|
| AC-01 "Accept All" visible when ≥ 2 files | §3.1 button render condition |
| AC-02 Bulk-saves all files with auto-detected values | §2.4 `handleAcceptAll` loop |
| AC-03 Progress indicator shows X / N | §3.2 in-progress panel |
| AC-04 Modal closes after full success | §2.4 `setTimeout(() => onComplete(), 1500)` |
| AC-05 Per-file errors logged; saving continues | §2.4 `errors.push(file.filename)` + loop continues |
| AC-06 Summary of saved vs failed | §3.2 partial-failure state |
| AC-07 Single-file step-through unaffected | `handleSave` delegates to `saveScript`; no change in call path |
| AC-08 Button hidden for single-file imports | §5.1 `totalFiles > 1` condition |
| AC-09 Folder tag applied in bulk saves | §6 tag consistency |

---

## 8. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements | `folder-import-accept-all.plan.md` ✅ |
| Design | Exact code changes | This document ✅ |
| Do | Implement in `FileImportQueue.tsx` | Updated component |
| Check | Gap analysis | `folder-import-accept-all.analysis.md` |
| Report | Completion report | `folder-import-accept-all.report.md` |

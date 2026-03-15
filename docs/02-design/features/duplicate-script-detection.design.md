# Design: Duplicate Script Detection on Import

**Feature**: duplicate-script-detection
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Plan Reference**: `docs/01-plan/features/duplicate-script-detection.plan.md`

---

## 1. Scope

All changes are confined to **`components/FileImportQueue.tsx`**.
No schema changes. No new files. No changes to other components.

---

## 2. Duplicate Definition (unchanged from Plan)

> A duplicate is an existing non-deleted script with the **same `title` (case-insensitive)**
> in the **same `folder_id`** (including `null` = Unfiled).

---

## 3. New State Variables

Add to the existing state block in `FileImportQueue`:

```typescript
// ── Duplicate-detection state (feature 7-13) ──────────────────────────

// Single-file flow: holds the conflicting script while the user decides.
// null = no conflict pending.
const [duplicateFound, setDuplicateFound] = useState<{
  id:         string;
  title:      string;
  version_no: number;
} | null>(null);

// Bulk (Accept All) flow: standing choice applied to all remaining duplicates.
// null = no standing choice yet (prompt will appear for each duplicate).
type DuplicateChoice = 'overwrite' | 'skip';
const [bulkDuplicateChoice, setBulkDuplicateChoice] = useState<DuplicateChoice | null>(null);
```

---

## 4. New Helper Functions

### 4.1 `checkDuplicate(title, folderId)`

Queries Supabase for an existing non-deleted script with the same title in the
same folder. Returns the conflicting record or `null`.

```typescript
/**
 * Checks whether a script with the same title (case-insensitive) already
 * exists in the target folder. Returns the conflicting record or null.
 */
async function checkDuplicate(
  title:    string,
  folderId: string | null | undefined,
): Promise<{ id: string; title: string; version_no: number } | null> {
  const { data } = await supabase
    .from('scripts')
    .select('id, title, version_no')
    .eq('is_deleted', false)
    .ilike('title', title)
    .eq('folder_id', folderId ?? null)   // null matches Unfiled scripts
    .maybeSingle();
  return data ?? null;
}
```

### 4.2 `overwriteScript(existingId, existingVersionNo, data)`

Updates an existing script record instead of inserting a new one.

```typescript
/**
 * Overwrites an existing script with new content and increments its version.
 * Returns null on success, or an error message string on failure.
 */
async function overwriteScript(
  existingId:        string,
  existingVersionNo: number,
  data: {
    full_script: string | null;
    script_type: string;
  },
): Promise<string | null> {
  try {
    const { error } = await supabase
      .from('scripts')
      .update({
        full_script: data.full_script,
        script_type: data.script_type,
        updated_by:  DEFAULT_USER,
        version_no:  existingVersionNo + 1,
      })
      .eq('id', existingId);
    if (error) throw error;
    return null;
  } catch (err: unknown) {
    return err instanceof Error ? err.message : 'Unknown error';
  }
}
```

---

## 5. Modified `handleSave` (single-file flow)

The existing flow:
```
handleSave → saveScript → advance
```

New flow with duplicate detection:
```
handleSave
  → checkDuplicate(title, folderId)
      ├─ no duplicate  → saveScript → advance   (unchanged)
      └─ duplicate     → setDuplicateFound(record)
                          return early (show inline prompt, do NOT advance)

handleOverwrite (user clicks Overwrite in prompt)
  → overwriteScript → setDuplicateFound(null) → advance

handleSkipDuplicate (user clicks Skip in prompt)
  → setDuplicateFound(null) → advance
```

Full replacement of `handleSave`:

```typescript
async function handleSave(data: CreateScriptInput) {
  setIsSubmitting(true);
  setSaveError(null);

  // Determine the effective folder_id (pre-assigned takes priority)
  const effectiveFolderId = preAssignedFolderId ?? data.folder_id ?? null;

  // Check for a duplicate before inserting
  const existing = await checkDuplicate(data.title, effectiveFolderId);

  if (existing) {
    // Pause and show the inline duplicate prompt; do not save yet
    setDuplicateFound(existing);
    setIsSubmitting(false);
    return;
  }

  // No duplicate — proceed with the normal insert
  const errMsg = await saveScript({
    title:       data.title,
    script_type: data.script_type,
    full_script: data.full_script ?? null,
    tags:        data.tags ?? [],
    folder_id:   data.folder_id ?? null,
    task:        data.task    ?? null,
    purpose:     data.purpose ?? null,
    note:        data.note    ?? null,
  });

  if (errMsg) {
    setSaveError(`Could not save "${currentFile.filename}": ${errMsg}`);
  } else {
    advance();
  }

  setIsSubmitting(false);
}
```

Two new handlers for the duplicate prompt buttons:

```typescript
/** User chose to overwrite the detected duplicate (single-file flow). */
async function handleOverwrite() {
  if (!duplicateFound) return;
  setIsSubmitting(true);

  const errMsg = await overwriteScript(
    duplicateFound.id,
    duplicateFound.version_no,
    {
      full_script: currentFile.content,
      script_type: currentFile.detectedType,
    },
  );

  if (errMsg) {
    setSaveError(`Could not overwrite "${currentFile.filename}": ${errMsg}`);
  } else {
    setDuplicateFound(null);
    advance();
  }

  setIsSubmitting(false);
}

/** User chose to skip the duplicate (single-file flow). */
function handleSkipDuplicate() {
  setDuplicateFound(null);
  advance();
}
```

---

## 6. Modified `handleAcceptAll` (bulk flow)

The existing loop calls `saveScript` directly for every file. The new loop
intercepts duplicates and either:
- applies the standing `bulkDuplicateChoice` silently, or
- pauses and sets `bulkPendingDuplicate` (shows a modal-style prompt).

New state needed for the bulk pause:

```typescript
// The duplicate encountered during Accept All; null = no pause pending
const [bulkPendingDuplicate, setBulkPendingDuplicate] = useState<{
  id:            string;
  title:         string;
  version_no:    number;
  file:          DroppedFile;  // the file that triggered the conflict
  folderTag:     string[];
  resolveWith:   (choice: DuplicateChoice) => void; // promise resolver
} | null>(null);
```

The bulk loop pauses by awaiting a promise that is resolved when the user
clicks a button in the duplicate prompt:

```typescript
async function handleAcceptAll() {
  setIsBulkSaving(true);
  setBulkProgress(0);
  setBulkErrors([]);
  setBulkDone(false);
  setBulkDuplicateChoice(null);  // reset standing choice for this batch

  const errors: string[] = [];

  for (const file of queue) {
    const folderTag = preAssignedFolderName
      ? [preAssignedFolderName.trim().toLowerCase()]
      : [];

    const effectiveFolderId = preAssignedFolderId ?? null;

    // Check for duplicate before inserting
    const existing = await checkDuplicate(file.suggestedTitle, effectiveFolderId);

    if (existing) {
      // Determine choice: use standing choice or pause and ask the user
      let choice: DuplicateChoice;

      if (bulkDuplicateChoiceRef.current !== null) {
        // Standing choice from a previous "Apply to all" decision
        choice = bulkDuplicateChoiceRef.current;
      } else {
        // Pause the loop and wait for the user to decide
        choice = await new Promise<DuplicateChoice>((resolve) => {
          setBulkPendingDuplicate({
            id:         existing.id,
            title:      existing.title,
            version_no: existing.version_no,
            file,
            folderTag,
            resolveWith: resolve,
          });
        });
        setBulkPendingDuplicate(null);
      }

      if (choice === 'overwrite') {
        const errMsg = await overwriteScript(existing.id, existing.version_no, {
          full_script: file.content,
          script_type: file.detectedType,
        });
        if (errMsg) errors.push(file.filename);
      }
      // choice === 'skip': do nothing, move to next file

    } else {
      // No duplicate — normal insert
      const errMsg = await saveScript({
        title:       file.suggestedTitle,
        script_type: file.detectedType,
        full_script: file.content,
        tags:        folderTag,
      });
      if (errMsg) errors.push(file.filename);
    }

    setBulkProgress((prev) => prev + 1);
  }

  setBulkErrors(errors);
  setBulkDone(true);

  if (errors.length === 0) {
    setTimeout(() => onComplete(), 1500);
  }
}
```

> **Implementation note on `bulkDuplicateChoiceRef`**: Because `setBulkDuplicateChoice`
> is async and the loop reads the value between awaits, use a `useRef` mirror alongside
> the state:
>
> ```typescript
> const bulkDuplicateChoiceRef = useRef<DuplicateChoice | null>(null);
> // Always update both together:
> function applyBulkChoice(choice: DuplicateChoice, applyToAll: boolean) {
>   if (applyToAll) {
>     bulkDuplicateChoiceRef.current = choice;
>     setBulkDuplicateChoice(choice);
>   }
>   bulkPendingDuplicate?.resolveWith(choice);
> }
> ```

---

## 7. UI: Single-file Duplicate Prompt

Rendered **inside the footer** of the normal single-file flow, replacing the
error message area when `duplicateFound !== null`.

```
┌──────────────────────────────────────────────────────────────┐
│  ⚠️  "audit_logins" already exists in this folder (v2).      │
│  What would you like to do?                                  │
│                                                              │
│  [Overwrite (save as v3)]     [Skip (keep existing)]         │
└──────────────────────────────────────────────────────────────┘
```

JSX placement — replaces the `{saveError && ...}` block in the footer:

```tsx
{/* Footer: duplicate prompt OR error + skip button */}
<div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between flex-shrink-0">

  {duplicateFound ? (
    /* ── Duplicate prompt (replaces error area) ── */
    <div className="w-full">
      <p className="text-sm font-medium text-amber-700 mb-3">
        ⚠️ &ldquo;{duplicateFound.title}&rdquo; already exists in this folder
        (v{duplicateFound.version_no}). What would you like to do?
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleOverwrite}
          disabled={isSubmitting}
          className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors disabled:opacity-50"
        >
          Overwrite (save as v{duplicateFound.version_no + 1})
        </button>
        <button
          type="button"
          onClick={handleSkipDuplicate}
          disabled={isSubmitting}
          className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
        >
          Skip (keep existing)
        </button>
      </div>
    </div>

  ) : (
    /* ── Normal footer (error + skip button) ── */
    <>
      <div className="flex-1 mr-4">
        {saveError && (
          <p className="text-sm text-red-600">{saveError}</p>
        )}
      </div>
      <button
        type="button"
        onClick={handleSkip}
        disabled={isSubmitting}
        className="px-5 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
      >
        {isLastFile ? 'Skip & Close' : 'Skip'}
      </button>
    </>
  )}

</div>
```

---

## 8. UI: Bulk Duplicate Prompt

Rendered as an **overlay panel** on top of the progress bar when
`bulkPendingDuplicate !== null`. The progress bar remains beneath it
(visible but inactive) to show context.

```
┌──────────────────────────────────────────────────────────────┐
│  ⚠️  Duplicate found                                         │
│                                                              │
│  "audit_logins" already exists in this folder (v2).          │
│  What would you like to do?                                  │
│                                                              │
│  [Overwrite]    [Skip]                                       │
│                                                              │
│  [ ] Apply this choice to all remaining duplicates           │
└──────────────────────────────────────────────────────────────┘
```

JSX — inserted inside the `(isBulkSaving || bulkDone)` branch, before the
existing in-progress / success / failure panels:

```tsx
{bulkPendingDuplicate && (
  <BulkDuplicatePrompt
    title={bulkPendingDuplicate.title}
    versionNo={bulkPendingDuplicate.version_no}
    onDecide={(choice, applyToAll) => applyBulkChoice(choice, applyToAll)}
  />
)}
```

Inline component (defined in the same file for simplicity):

```tsx
function BulkDuplicatePrompt({
  title,
  versionNo,
  onDecide,
}: {
  title:     string;
  versionNo: number;
  onDecide:  (choice: DuplicateChoice, applyToAll: boolean) => void;
}) {
  const [applyToAll, setApplyToAll] = useState(false);

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-white/90 rounded-b-2xl z-10 p-6">
      <div className="w-full max-w-md space-y-4 text-center">
        <p className="text-sm font-semibold text-amber-700">⚠️ Duplicate found</p>
        <p className="text-sm text-slate-700">
          &ldquo;{title}&rdquo; already exists in this folder (v{versionNo}).
          What would you like to do?
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => onDecide('overwrite', applyToAll)}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors"
          >
            Overwrite
          </button>
          <button
            type="button"
            onClick={() => onDecide('skip', applyToAll)}
            className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Skip
          </button>
        </div>
        <label className="flex items-center justify-center gap-2 text-sm text-slate-500 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={applyToAll}
            onChange={(e) => setApplyToAll(e.target.checked)}
            className="rounded"
          />
          Apply this choice to all remaining duplicates
        </label>
      </div>
    </div>
  );
}
```

---

## 9. State Reset

When the modal closes (`onComplete` is called), all state resets automatically
because `FileImportQueue` unmounts. No explicit cleanup needed.

---

## 10. Rendering Logic Summary

```
FileImportQueue renders:
  ├─ Header (unchanged)
  ├─ Folder banner (unchanged, conditional)
  │
  ├─ IF isBulkSaving || bulkDone:
  │    └─ Bulk progress panel
  │         └─ IF bulkPendingDuplicate: <BulkDuplicatePrompt> overlay
  │
  └─ ELSE (single-file flow):
       ├─ File info strip (unchanged)
       ├─ ScriptForm (unchanged)
       └─ Footer:
            ├─ IF duplicateFound:    duplicate prompt (Overwrite / Skip)
            └─ ELSE:                 error area + Skip button (unchanged)
```

---

## 11. Acceptance Criteria (from Plan, mapped to design)

| AC | Design Element |
|----|----------------|
| AC-01 | `checkDuplicate()` called in `handleSave` before insert; sets `duplicateFound` if hit |
| AC-02 | `handleOverwrite()` calls `overwriteScript()` with `version_no + 1` |
| AC-03 | `handleSkipDuplicate()` calls `advance()` without touching the DB |
| AC-04 | `checkDuplicate()` returns `null` → normal `saveScript()` path unchanged |
| AC-05 | `handleAcceptAll()` calls `checkDuplicate()` for each file in the loop |
| AC-06 | `applyToAll` checkbox in `BulkDuplicatePrompt` sets `bulkDuplicateChoiceRef` |
| AC-07 | `.ilike('title', title)` is case-insensitive in Postgres |
| AC-08 | When `checkDuplicate()` returns `null`, `handleSave` follows the original path |

---

## 12. Files Changed

| File | Type | Summary |
|------|------|---------|
| `components/FileImportQueue.tsx` | Modify | Add `checkDuplicate`, `overwriteScript`, duplicate state, prompt UI for both flows |

No other files change.

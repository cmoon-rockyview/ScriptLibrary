# Design: Folder Delete Confirmation with Script Deletion Option

**Feature**: folder-delete-confirm
**Phase**: Design
**Date**: 2026-03-14
**Status**: In Progress
**References**: `docs/01-plan/features/folder-delete-confirm.plan.md`

---

## 1. Architecture Overview

This is a **client-side UI enhancement** to the existing `FolderSidebar` component. No new components, no new API endpoints, no schema changes.

The modification replaces the current single-choice "Delete?" confirmation (Yes/No) with a two-choice confirmation that asks users whether to also delete the scripts inside the folder.

**Component hierarchy:**
```
FolderSidebar.tsx (client component)
  └── Existing delete flow, modified:
       └── "Delete folder only" vs "Delete folder and scripts"
```

**Supabase operations** (sequential, same file):
- Option 1: `UPDATE folders SET is_deleted = true WHERE id = ?`
- Option 2: `UPDATE folders SET is_deleted = true WHERE id = ?`
           + `UPDATE scripts SET is_deleted = true WHERE folder_id = ?`

---

## 2. Component: `FolderSidebar.tsx` — Modified State

### 2.1 New State: Delete Option Selection

Add a new state variable to track which delete option user selects:

```typescript
// What the user has chosen when delete confirmation is shown:
// undefined = no delete in progress
// 'folder-only' = delete folder, keep scripts (default)
// 'folder-and-scripts' = delete both
const [deleteOption, setDeleteOption] = useState<'folder-only' | 'folder-and-scripts'>('folder-only');
```

This state is:
- Initialized to `'folder-only'` (safer default)
- Only active while `deletingFolderId` is set
- Resets to `'folder-only'` after each delete completes

### 2.2 State Transition Diagram

```
[User clicks trash icon]
        ↓
[deletingFolderId = folder.id]   (existing state, unchanged)
        ↓
[deleteOption resets to 'folder-only']  (ensure default on each action)
        ↓
[Show two-choice confirmation inline]
        ↓
[User clicks option]  →  [setDeleteOption(option)]
        ↓
[Execute delete based on option]
        ↓
[Clear states: deletingFolderId = null, deleteOption = 'folder-only']
```

---

## 3. Component: `FolderSidebar.tsx` — UI Changes

### 3.1 Delete Confirmation UI (Modified)

Replace the current inline delete confirmation from:

```tsx
// BEFORE (current):
<span className="text-xs text-red-600 flex-1">
  Delete folder?
</span>
<button onClick={() => confirmDelete(folder.id)}>Yes</button>
<button onClick={() => setDeletingFolderId(null)}>No</button>
```

To (new, two-choice):

```tsx
// AFTER:
<span className="text-xs text-red-600 flex-1 mb-2">
  Delete folder "{folder.name}"?
</span>

<div className="flex items-stretch gap-1.5">
  <button
    onClick={() => handleDeleteOption('folder-only')}
    className={`flex-1 px-2 py-1.5 text-xs font-medium rounded border ${
      deleteOption === 'folder-only'
        ? 'bg-indigo-100 border-indigo-600 text-indigo-700'
        : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400'
    }`}
  >
    Delete folder only
  </button>

  <button
    onClick={() => handleDeleteOption('folder-and-scripts')}
    className={`flex-1 px-2 py-1.5 text-xs font-medium rounded border ${
      deleteOption === 'folder-and-scripts'
        ? 'bg-red-100 border-red-600 text-red-700'
        : 'bg-white border-slate-200 text-slate-700 hover:border-red-400'
    }`}
  >
    Delete folder and scripts
  </button>

  <button
    onClick={() => setDeletingFolderId(null)}
    className="text-xs text-slate-400 hover:text-slate-600"
  >
    Cancel
  </button>
</div>
```

### 3.2 Visual Design Decisions

| Decision | Rationale |
|----------|------------|
| Button width equal (flex-1) | Visual balance, neither option looks primary by default |
| "Delete folder only" default highlighted | Safer default; user must actively choose destructive option |
| Destructive option uses red color | Visual cue that this removes data permanently |
| Cancel button subtle | Avoids accidentally clicking it when user meant to choose an option |

---

## 4. Component: `FolderSidebar.tsx` — Handler Changes

### 4.1 Option Selection Handler

New handler to capture user's delete choice:

```typescript
function handleDeleteOption(option: 'folder-only' | 'folder-and-scripts') {
  setDeleteOption(option);
  executeDelete(deletingFolderId!, option);
}
```

This handler:
- Captures the user's explicit choice
- Calls `executeDelete` with the folder ID and option
- Button visual state updates via `deleteOption` state

### 4.2 Updated Delete Handler

Modify the existing `confirmDelete` function signature and implementation:

```typescript
// BEFORE (current):
async function confirmDelete(folderId: string) {
  const { error } = await supabase
    .from('folders')
    .update({ is_deleted: true })
    .eq('id', folderId);

  if (!error) {
    onFoldersChanged(folders.filter(f => f.id !== folderId));
    if (selectedFolderId === folderId) onSelectFolder(null);
  }
  setDeletingFolderId(null);
}

// AFTER (new):
async function executeDelete(folderId: string, option: 'folder-only' | 'folder-and-scripts') {
  let error: PostgrestError<unknown> | null = null;

  // Step 1: Always soft-delete the folder
  const folderResult = await supabase
    .from('folders')
    .update({ is_deleted: true })
    .eq('id', folderId);
  error = folderResult.error;

  // Step 2: If "delete all", also soft-delete the scripts
  if (!error && option === 'folder-and-scripts') {
    const scriptsResult = await supabase
      .from('scripts')
      .update({ is_deleted: true })
      .eq('folder_id', folderId);
    error = scriptsResult.error;
  }

  if (!error) {
    // Remove folder from local state
    onFoldersChanged(folders.filter(f => f.id !== folderId));

    // If deleted folder was selected, fall back to "All Scripts"
    if (selectedFolderId === folderId) {
      onSelectFolder(null);
    }
  }

  // Reset delete state regardless of success or error
  setDeletingFolderId(null);
  setDeleteOption('folder-only'); // Reset to safer default
}
```

Handler behavior:
- **Always** deletes the folder record (soft delete)
- **Conditionally** deletes scripts only when user selects that option
- **Sequential** operations (folder first, then scripts if needed)
- **Error handling**: if folder delete fails, script delete is skipped
- **State reset**: both `deletingFolderId` and `deleteOption` cleared on completion/error

---

## 5. Supabase Operations

### 5.1 "Delete folder only" Flow

```
┌─────────────────────────────────────────────────────┐
│ User clicks "Delete folder only"               │
└─────────────────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────────┐
│ UPDATE folders                                │
│ SET is_deleted = true                         │
│ WHERE id = <folder-id>                      │
└─────────────────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────────┐
│ Folder removed from UI (ON DELETE SET NULL      │
│ already handled by existing FK constraint)         │
│ scripts.folder_id → NULL                      │
└─────────────────────────────────────────────────────┘
```

**Result**: Folder gone. Scripts still exist, but their `folder_id` is now `NULL`. They appear in "All Scripts" view as "Unfiled".

### 5.2 "Delete folder and scripts" Flow

```
┌─────────────────────────────────────────────────────┐
│ User clicks "Delete folder and scripts"          │
└─────────────────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────────┐
│ UPDATE folders                                │
│ SET is_deleted = true                         │
│ WHERE id = <folder-id>                      │
└─────────────────────────────────────────────────────┘
                  ↓
                  ↓ (if folder update succeeded)
┌─────────────────────────────────────────────────────┐
│ UPDATE scripts                                │
│ SET is_deleted = true                         │
│ WHERE folder_id = <folder-id>                  │
└─────────────────────────────────────────────────────┘
```

**Result**: Folder gone. All scripts that were in the folder are also soft-deleted and hidden from all views.

---

## 6. Error Handling

| Scenario | Behavior |
|----------|------------|
| Folder update fails | Stop, show error, reset `deletingFolderId` and `deleteOption`. Scripts remain untouched. |
| Folder succeeds, script update fails | Scripts remain visible (soft-delete didn't apply). Folder is gone. User can delete scripts manually. |
| Network timeout | Retry capability not in MVP; user can retry by clicking delete again. |
| Partial failure (some scripts not deleted) | Not possible: Supabase `UPDATE ... WHERE folder_id = ?` is atomic. |

---

## 7. Behavior Table

| User Action | deleteOption State | Supabase Operation | UI Result |
|--------------|-------------------|-------------------|-----------|
| Click trash icon | `'folder-only'` (default) | Show two-choice confirmation |
| Click "Delete folder only" | `'folder-only'` | Folder soft-deleted, scripts unfiled (`folder_id = NULL`) |
| Click "Delete folder and scripts" | `'folder-and-scripts'` | Folder soft-deleted, scripts soft-deleted |
| Click Cancel | `'folder-only'` | Reset to normal folder row view |
| Delete succeeds | `'folder-only'` | Folder removed from sidebar, view falls back to "All Scripts" if needed |
| Delete succeeds | `'folder-and-scripts'` | Folder + scripts removed from all views |

---

## 8. Affected Files

```diff
 components/FolderSidebar.tsx
   ~ Add deleteOption state: useState<'folder-only' | 'folder-and-scripts'>('folder-only')
   ~ Modify confirmDelete to executeDelete(folderId, option)
   ~ Update delete confirmation JSX to show two-choice UI with visual selection state
```

No other files change.

---

## 9. Implementation Order

| Step | File | Change |
|------|------|--------|
| 1 | `components/FolderSidebar.tsx` | Add `deleteOption` state declaration |
| 2 | `components/FolderSidebar.tsx` | Add `handleDeleteOption` function |
| 3 | `components/FolderSidebar.tsx` | Modify `confirmDelete` to `executeDelete` with option parameter |
| 4 | `components/FolderSidebar.tsx` | Update delete confirmation JSX to two-choice UI |
| 5 | Manual test: "Delete folder only" | Scripts should become Unfiled |
| 6 | Manual test: "Delete folder and scripts" | Both folder and scripts should be hidden |

---

## 10. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Clicking trash icon shows two-option inline confirmation | `FolderSidebar` delete confirmation JSX with two buttons |
| AC-02 | "Delete folder only" option is default (highlighted) | `deleteOption` initialized to `'folder-only'`, visual highlighting via className |
| AC-03 | "Delete folder only" soft-deletes folder and unfiles its scripts | `executeDelete` with `'folder-only'` calls `UPDATE folders` only |
| AC-04 | "Delete folder and scripts" soft-deletes both folder and its scripts | `executeDelete` with `'folder-and-scripts'` calls both `UPDATE folders` and `UPDATE scripts` |
| AC-05 | After "Delete folder only", scripts appear in "All Scripts" view | `UPDATE folders` triggers FK `ON DELETE SET NULL` for scripts |
| AC-06 | After "Delete folder and scripts", scripts are hidden from all views | `UPDATE scripts ... is_deleted = true WHERE folder_id = ?` |
| AC-07 | If deleted folder was selected, view falls back to "All Scripts" | `executeDelete` calls `onSelectFolder(null)` when `selectedFolderId === folderId` |
| AC-08 | Error messages shown if Supabase updates fail | `error` check from Supabase results, state reset on error |
| AC-09 | Cancel button closes confirmation without changes | `setDeletingFolderId(null)` without calling `executeDelete` |

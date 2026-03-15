# Design: Create New Folder from Script Form

**Summary**: Allow users to create a new folder directly from the ScriptForm folder dropdown, without leaving the form

**Project**: ScriptLibrary
**Version**: N/A
**Author**: Claude
**Date**: 2026-03-14
**Status**: Draft
**Planning Doc**: [script-form-new-folder.plan.md](../../01-plan/features/script-form-new-folder.plan.md)

---

## 1. Overview

### 1.1 Design Goals

- Add a `+ Create new folder…` sentinel option to the ScriptForm folder `<select>` that reveals an inline creation input
- Remove the `availableFolders.length > 0` guard so the folder section always renders when `availableFolders` is provided (including an empty array)
- Update `/scripts/new` page to fetch and pass folders, making the folder field visible for the first time
- Propagate the newly created folder to the parent component via an `onFolderCreated` callback so the sidebar updates without a full page reload

### 1.2 Design Principles

- **Minimal surface area**: All changes confined to `ScriptForm.tsx`, `scripts/new/page.tsx`, and `ScriptList.tsx`
- **No schema changes**: Reuses the existing `folders` table and `scripts.folder_id` FK
- **Graceful degradation**: If `availableFolders` is not passed at all, the folder section stays hidden (backward-compatible)
- **Inline UX**: Folder creation happens in-place — no modal, no navigation

---

## 2. Architecture

### 2.1 Component Diagram

```
ScriptForm
├── Folder section (always shown when availableFolders prop provided)
│   ├── <select> with:
│   │   ├── "— None (Unfiled) —"
│   │   ├── existing folder options
│   │   └── "➕ Create new folder…"  ← NEW sentinel option
│   └── [inline input] (shown when sentinel selected)
│       ├── Text input: "New folder name…"
│       ├── ✓ Confirm button
│       ├── ✗ Cancel button
│       └── [error message] (duplicate name / Supabase error)
│
├── onFolderCreated callback (NEW prop)
│   └── called with the new Folder object after successful creation
│
└── onSubmit (unchanged — folder_id is already included)

scripts/new/page.tsx
├── useEffect → supabase.from('folders').select('*') on mount
├── folders state (Folder[])
├── handleFolderCreated(folder) → setFolders(prev => [...prev, folder])
└── <ScriptForm availableFolders={folders} onFolderCreated={handleFolderCreated} />

ScriptList.tsx (inline modal)
├── handleFolderCreated(folder) → setFolders(prev => [...prev, folder].sort())
└── <ScriptForm availableFolders={folders} onFolderCreated={handleFolderCreated} />
```

### 2.2 State Flow in ScriptForm

```
User opens folder <select>
    ↓
User picks "➕ Create new folder…"
    ↓
setShowNewFolderInput(true)
    ↓
Inline input appears
    ↓
User types name → setNewFolderName(value)
    ↓
User clicks ✓ (or presses Enter)
    ↓
[validation: name.trim() must be non-empty]
    ↓
supabase.from('folders').insert({name, created_by, parent_id: null})
    ↓
[success]                    [error]
    ↓                            ↓
setFolderId(newFolder.id)   setNewFolderError(message)
setLocalFolders([...prev])  (input stays open)
onFolderCreated(newFolder)
setShowNewFolderInput(false)
setNewFolderName('')
```

### 2.3 Sentinel Value

A string constant `CREATE_NEW_FOLDER_SENTINEL = '__CREATE_NEW__'` is used as the `<option value>` for the creation entry. When the `<select>` onChange fires with this value, the input is revealed instead of setting a real folder ID.

---

## 3. Data Model

### 3.1 No schema changes

```typescript
// Folder (existing — no changes)
export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}
```

### 3.2 New ScriptFormProps additions

```typescript
interface ScriptFormProps {
  initialValues?: { ... };           // unchanged
  onSubmit: (data: CreateScriptInput) => Promise<void>;  // unchanged
  isSubmitting: boolean;             // unchanged
  submitLabel?: string;              // unchanged
  availableFolders?: Folder[];       // unchanged (now also works with length === 0)

  /** NEW: Called after a folder is created inline, so parent can update its state */
  onFolderCreated?: (folder: Folder) => void;
}
```

---

## 4. API Specification

No new endpoints. Uses existing Supabase auto-generated REST via the JS client.

| Operation | Table | Used by |
|-----------|-------|---------|
| `SELECT *` | `folders` | `scripts/new/page.tsx` on mount |
| `INSERT` | `folders` | ScriptForm inline creation |

#### Folder insert payload
```typescript
{
  name: trimmedName,
  created_by: userEmail,   // from supabase.auth.getUser()
  parent_id: null,         // always root-level from script form
}
```

---

## 5. UI/UX Design

### 5.1 Folder Section — Default State

```
Folder
┌──────────────────────────────────────────────┐
│ — None (Unfiled) —                         ▼ │
└──────────────────────────────────────────────┘

(dropdown open)
  ─ — None (Unfiled) —
  ─ Database Maintenance
  ─ Reporting
  ───────────────────────
  ➕ Create new folder…
```

### 5.2 Folder Section — After Selecting "Create new folder…"

```
Folder
┌──────────────────────────────────────────────┐
│ — None (Unfiled) —                         ▼ │  ← select resets to "None"
└──────────────────────────────────────────────┘

┌──────────────────────────────────┬───┬───┐
│ New folder name…                 │ ✓ │ ✗ │
└──────────────────────────────────┴───┴───┘
```

### 5.3 Folder Section — Error State

```
Folder
┌──────────────────────────────────────────────┐
│ — None (Unfiled) —                         ▼ │
└──────────────────────────────────────────────┘

┌──────────────────────────────────┬───┬───┐
│ Database Maintenance             │ ✓ │ ✗ │
└──────────────────────────────────┴───┴───┘
⚠ A folder with this name already exists.
```

### 5.4 Folder Section — After Successful Creation

```
Folder
┌──────────────────────────────────────────────┐
│ New Folder Name                            ▼ │  ← auto-selected
└──────────────────────────────────────────────┘
(inline input disappears)
```

### 5.5 Empty Folders State (scripts/new page — new users)

```
Folder
┌──────────────────────────────────────────────┐
│ — None (Unfiled) —                         ▼ │
└──────────────────────────────────────────────┘

(dropdown open)
  ─ — None (Unfiled) —
  ───────────────────────
  ➕ Create new folder…       ← Only option besides None
```

---

## 6. Error Handling

| Scenario | Behavior |
|----------|----------|
| Empty folder name | Confirm button disabled; placeholder reads "New folder name…" |
| Supabase insert error | Show `newFolderError` message below input; input stays open |
| Folder name already exists (duplicate) | Detect via Supabase unique constraint error or client-side check; show inline message |
| Network error | Same as Supabase insert error |
| User cancels (clicks ✗ or Escape) | Input hidden; `folderId` reverts to previously selected value; `newFolderName` cleared |

---

## 7. Implementation Guide

### 7.1 Implementation Order

1. [ ] Add `onFolderCreated` prop to `ScriptFormProps` in `components/ScriptForm.tsx`
2. [ ] Add local state in `ScriptForm`: `showNewFolderInput`, `newFolderName`, `newFolderError`, `localFolders` (copy of `availableFolders` that can be extended)
3. [ ] Change folder section guard from `availableFolders && availableFolders.length > 0` to just `availableFolders !== undefined`
4. [ ] Add `CREATE_NEW_FOLDER_SENTINEL` constant and sentinel `<option>` in dropdown
5. [ ] Handle sentinel selection: `onChange` check → `setShowNewFolderInput(true)`, reset select value
6. [ ] Render inline input when `showNewFolderInput` is true
7. [ ] Implement `handleCreateFolder()` in ScriptForm — Supabase insert + onFolderCreated callback
8. [ ] Update `app/(app)/scripts/new/page.tsx` — add folders fetch on mount and `handleFolderCreated` handler
9. [ ] Update `components/ScriptList.tsx` — add `onFolderCreated` to inline modal's `<ScriptForm>`

### 7.2 Key Code — ScriptForm.tsx

```typescript
// New constant (module scope)
const CREATE_NEW_FOLDER_SENTINEL = '__CREATE_NEW__';

// New props
interface ScriptFormProps {
  // ...existing props...
  onFolderCreated?: (folder: Folder) => void;
}

// New state (inside component)
const [showNewFolderInput, setShowNewFolderInput] = useState(false);
const [newFolderName, setNewFolderName] = useState('');
const [newFolderError, setNewFolderError] = useState('');
// localFolders mirrors availableFolders but grows when user creates a folder inline
const [localFolders, setLocalFolders] = useState<Folder[]>(availableFolders ?? []);

// Keep localFolders in sync if parent passes updated list (e.g., after page refresh)
// Note: only update if no inline creation is in progress to avoid flickering
useEffect(() => {
  setLocalFolders(availableFolders ?? []);
}, [availableFolders]);

// Handle select change
function handleFolderSelectChange(value: string) {
  if (value === CREATE_NEW_FOLDER_SENTINEL) {
    setShowNewFolderInput(true);
    // Don't set folderId — keep current selection until creation succeeds
  } else {
    setFolderId(value || null);
  }
}

// Create folder inline
async function handleCreateFolder() {
  const trimmed = newFolderName.trim();
  if (!trimmed) return;

  setNewFolderError('');

  // Client-side duplicate check
  if (localFolders.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
    setNewFolderError('A folder with this name already exists.');
    return;
  }

  const { data: { user } } = await supabase.auth.getUser();
  const userEmail = user?.email ?? 'local_user';

  const { data, error } = await supabase
    .from('folders')
    .insert({ name: trimmed, created_by: userEmail, parent_id: null })
    .select('*')
    .single();

  if (error || !data) {
    setNewFolderError('Failed to create folder. Please try again.');
    return;
  }

  const newFolder = data as Folder;
  setLocalFolders((prev) => [...prev, newFolder].sort((a, b) => a.name.localeCompare(b.name)));
  setFolderId(newFolder.id);
  onFolderCreated?.(newFolder);
  setShowNewFolderInput(false);
  setNewFolderName('');
}

function handleCancelNewFolder() {
  setShowNewFolderInput(false);
  setNewFolderName('');
  setNewFolderError('');
}

function handleNewFolderKeyDown(e: React.KeyboardEvent) {
  if (e.key === 'Enter') { e.preventDefault(); handleCreateFolder(); }
  if (e.key === 'Escape') handleCancelNewFolder();
}

// Folder section JSX (replaces existing section)
{availableFolders !== undefined && (
  <div>
    <label htmlFor="folder" className="...">Folder</label>
    <select
      id="folder"
      value={showNewFolderInput ? CREATE_NEW_FOLDER_SENTINEL : (folderId ?? '')}
      onChange={(e) => handleFolderSelectChange(e.target.value)}
      className="..."
    >
      <option value="">— None (Unfiled) —</option>
      {localFolders.map((f) => (
        <option key={f.id} value={f.id}>{f.name}</option>
      ))}
      <option disabled>──────────────</option>
      <option value={CREATE_NEW_FOLDER_SENTINEL}>+ Create new folder…</option>
    </select>

    {showNewFolderInput && (
      <div className="mt-2 flex items-center gap-2">
        <input
          autoFocus
          type="text"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          onKeyDown={handleNewFolderKeyDown}
          placeholder="New folder name…"
          className="flex-1 px-3 py-2 border border-violet-400 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20"
        />
        <button
          type="button"
          onClick={handleCreateFolder}
          disabled={!newFolderName.trim()}
          className="px-3 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl disabled:opacity-40 transition-colors"
        >✓</button>
        <button
          type="button"
          onClick={handleCancelNewFolder}
          className="px-3 py-2 text-sm text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
        >✗</button>
      </div>
    )}

    {newFolderError && (
      <p className="mt-1.5 text-xs text-rose-600 font-medium">{newFolderError}</p>
    )}
  </div>
)}
```

### 7.3 Key Code — scripts/new/page.tsx

```typescript
// Add to imports
import { useEffect } from 'react';
import type { Folder } from '@/types/script';

// Add inside CreateScriptPage()
const [folders, setFolders] = useState<Folder[]>([]);

useEffect(() => {
  supabase
    .from('folders')
    .select('*')
    .eq('is_deleted', false)
    .order('name', { ascending: true })
    .then(({ data }) => {
      if (data) setFolders(data as Folder[]);
    });
}, []);

function handleFolderCreated(folder: Folder) {
  setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
}

// In JSX — update ScriptForm:
<ScriptForm
  onSubmit={handleSubmit}
  isSubmitting={isSubmitting}
  submitLabel="Save Script"
  availableFolders={folders}
  onFolderCreated={handleFolderCreated}
/>
```

### 7.4 Key Code — ScriptList.tsx (inline modal)

```typescript
// In the inline modal ScriptForm usage — add onFolderCreated:
<ScriptForm
  initialValues={{ ..., folder_id: formFolderId }}
  availableFolders={folders}
  onSubmit={handleCreateScript}
  isSubmitting={isSubmittingScript}
  submitLabel="Save Script"
  onFolderCreated={(folder) => {
    setFolders((prev) =>
      [...prev, folder].sort((a, b) => a.name.localeCompare(b.name))
    );
  }}
/>
```

---

## 8. Component List

| Component | Location | Change Type | Responsibility |
|-----------|----------|-------------|----------------|
| ScriptForm | `components/ScriptForm.tsx` | Modified | Inline folder creation UX + `onFolderCreated` callback |
| CreateScriptPage | `app/(app)/scripts/new/page.tsx` | Modified | Fetch folders on mount; pass to ScriptForm |
| ScriptList | `components/ScriptList.tsx` | Modified | Pass `onFolderCreated` handler to inline modal |

---

## 9. Coding Conventions

| Item | Applied Convention |
|------|--------------------|
| Sentinel constant | `SCREAMING_SNAKE_CASE`, module-level |
| State variables | camelCase: `showNewFolderInput`, `newFolderName`, `localFolders` |
| Handler naming | `handle` prefix: `handleCreateFolder`, `handleCancelNewFolder` |
| Supabase auth | `supabase.auth.getUser()` (same pattern as `scripts/new/page.tsx`) |
| Error display | Inline `<p>` below the input — no alerts or toasts |

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-03-14 | Initial design draft | Claude |

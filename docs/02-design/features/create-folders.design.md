# Design: Virtual Folders for Script Organization

**Feature**: create-folders
**Phase**: Design
**Date**: 2026-03-13
**Status**: In Progress
**References**: `docs/01-plan/features/create-folders.plan.md`

---

## 1. Architecture Overview

```
app/(app)/page.tsx  (server component)
  → fetches scripts + folders from Supabase
  └── ScriptList.tsx  (client — owns all state)
        ├── FolderSidebar.tsx  (client — folder CRUD + drop targets)
        │     └── FolderItem.tsx  (client — single folder row with rename/delete)
        └── [existing] DropZone → FileImportQueue → ScriptCard (draggable)
```

**State authority**: `ScriptList` owns `selectedFolderId` and `folders[]`. Both `FolderSidebar` and the script list area read from and write back to `ScriptList` via callbacks.

**No new pages** — all folder UI lives inside the existing list page layout.

---

## 2. Database Migration

Run this SQL in the Supabase SQL Editor **after** the existing `schema.sql`:

```sql
-- ============================================================
-- create-folders migration
-- Add virtual folder support to the Script Library.
-- ============================================================

-- Step 1: Create the folders table
CREATE TABLE IF NOT EXISTS folders (

  -- Unique identifier for each folder
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- The folder display name — required, e.g. "Database Maintenance"
  name        TEXT NOT NULL,

  -- Who created the folder (placeholder until auth is added)
  created_by  TEXT NOT NULL DEFAULT 'local_user',

  -- Automatic timestamps
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Soft delete: mark as deleted instead of removing the row
  is_deleted  BOOLEAN NOT NULL DEFAULT FALSE
);

-- Index for fast listing of active folders sorted by name
CREATE INDEX IF NOT EXISTS idx_folders_is_deleted ON folders (is_deleted);

-- Auto-update trigger for folders.updated_at
-- Reuses the same update_updated_at_column() function already created for scripts
CREATE TRIGGER trg_folders_updated_at
  BEFORE UPDATE ON folders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();


-- Step 2: Add folder_id column to scripts table
-- ON DELETE SET NULL: deleting a folder makes its scripts "Unfiled", not deleted
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS folder_id UUID
  REFERENCES folders(id)
  ON DELETE SET NULL;

-- Index for fast "show scripts in folder X" queries
CREATE INDEX IF NOT EXISTS idx_scripts_folder_id ON scripts (folder_id);
```

---

## 3. TypeScript Types

Add to `types/script.ts` (append):

```typescript
/**
 * Folder — represents one virtual folder record from the `folders` table.
 */
export interface Folder {
  id: string;           // UUID primary key
  name: string;         // Display name, e.g. "Database Maintenance"
  created_by: string;   // 'local_user' for MVP
  created_at: string;   // ISO 8601 datetime
  updated_at: string;   // ISO 8601 datetime
  is_deleted: boolean;  // Soft delete flag
}

/**
 * CreateFolderInput — data required when inserting a new folder.
 */
export type CreateFolderInput = {
  name: string;
};
```

Update the existing `Script` interface — add one field:

```typescript
// Add inside the Script interface, after the `tags` field:
folder_id: string | null;   // UUID of the assigned folder; null = "Unfiled"
```

---

## 4. Updated Data Access Patterns

### 4.1 Fetch all active folders (List page — server)

```typescript
// app/(app)/page.tsx — alongside the scripts fetch
const { data: foldersData } = await supabase
  .from('folders')
  .select('*')
  .eq('is_deleted', false)
  .order('name', { ascending: true });
```

### 4.2 Create a folder (client)

```typescript
const { data, error } = await supabase
  .from('folders')
  .insert({ name: name.trim(), created_by: DEFAULT_USER })
  .select('*')
  .single();
```

### 4.3 Rename a folder (client)

```typescript
const { error } = await supabase
  .from('folders')
  .update({ name: newName.trim() })
  .eq('id', folderId);
```

### 4.4 Delete a folder (client — soft delete)

```typescript
// Scripts with this folder_id automatically become NULL via ON DELETE SET NULL
const { error } = await supabase
  .from('folders')
  .update({ is_deleted: true })
  .eq('id', folderId);
```

### 4.5 Assign a script to a folder (drag-and-drop, client)

```typescript
// folderId can be a UUID (assign) or null (move to Unfiled)
const { error } = await supabase
  .from('scripts')
  .update({ folder_id: folderId })
  .eq('id', scriptId);
```

---

## 5. Updated Page: `app/(app)/page.tsx`

Add a parallel `folders` fetch alongside the existing `scripts` fetch:

```typescript
// Fetch scripts and folders in parallel for faster load
const [{ data: scriptData, error: scriptError }, { data: folderData }] =
  await Promise.all([
    supabase
      .from('scripts')
      .select('id, title, script_type, full_script, task, purpose, note, tags, folder_id, created_at, updated_at, version_no, created_by, updated_by, is_deleted')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false }),

    supabase
      .from('folders')
      .select('*')
      .eq('is_deleted', false)
      .order('name', { ascending: true }),
  ]);

// Pass both to ScriptList
return (
  <div>
    <ScriptList
      initialScripts={(scriptData ?? []) as Script[]}
      initialFolders={(folderData ?? []) as Folder[]}
    />
  </div>
);
```

Note: `folder_id` is now included in the scripts `select()` call.

---

## 6. Component: `FolderSidebar`

**File**: `components/FolderSidebar.tsx`
**Type**: Client component (`'use client'`)

### 6.1 Props

```typescript
interface FolderSidebarProps {
  /** Current list of active (non-deleted) folders */
  folders: Folder[];

  /** Currently selected folder UUID, or null for "All Scripts" */
  selectedFolderId: string | null;

  /** Called when the user clicks a folder or "All Scripts" */
  onSelectFolder: (folderId: string | null) => void;

  /** Called when a ScriptCard is dropped onto a folder */
  onScriptDropped: (scriptId: string, targetFolderId: string) => void;

  /** Called when a folder is created, renamed, or deleted — refreshes parent state */
  onFoldersChanged: (updatedFolders: Folder[]) => void;
}
```

### 6.2 State

```typescript
// True while a script is being dragged over this specific folder row
const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

// Controls the "new folder" inline input — empty string = hidden
const [newFolderName, setNewFolderName] = useState('');
const [isCreating, setIsCreating] = useState(false);   // Supabase insert in progress

// Which folder is being renamed and its current edit value
const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
const [editingName, setEditingName] = useState('');

// Non-blocking error (e.g. folder name already taken)
const [error, setError] = useState<string | null>(null);
```

### 6.3 Drag Event Handlers (folder row = drop target)

Each folder row handles:

```typescript
function handleDragOver(e: React.DragEvent, folderId: string) {
  e.preventDefault();               // allow drop
  setDragOverFolderId(folderId);
}

function handleDragLeave() {
  setDragOverFolderId(null);
}

async function handleDrop(e: React.DragEvent, folderId: string) {
  e.preventDefault();
  setDragOverFolderId(null);
  const scriptId = e.dataTransfer.getData('text/plain');
  if (!scriptId) return;
  onScriptDropped(scriptId, folderId);   // parent updates Supabase + refreshes
}
```

### 6.4 Folder CRUD Handlers

```typescript
// Create
async function handleCreateFolder() {
  if (!newFolderName.trim()) return;
  setIsCreating(true);
  const { data, error } = await supabase
    .from('folders')
    .insert({ name: newFolderName.trim(), created_by: DEFAULT_USER })
    .select('*').single();
  if (!error && data) {
    onFoldersChanged([...folders, data as Folder].sort((a, b) => a.name.localeCompare(b.name)));
    setNewFolderName('');
  }
  setIsCreating(false);
}

// Rename (save)
async function handleRenameConfirm(folderId: string) {
  if (!editingName.trim()) { setEditingFolderId(null); return; }
  const { error } = await supabase.from('folders')
    .update({ name: editingName.trim() }).eq('id', folderId);
  if (!error) {
    onFoldersChanged(folders.map(f =>
      f.id === folderId ? { ...f, name: editingName.trim() } : f
    ));
  }
  setEditingFolderId(null);
}

// Delete
async function handleDelete(folderId: string) {
  const { error } = await supabase.from('folders')
    .update({ is_deleted: true }).eq('id', folderId);
  if (!error) {
    onFoldersChanged(folders.filter(f => f.id !== folderId));
    if (selectedFolderId === folderId) onSelectFolder(null); // fall back to "All"
  }
}
```

### 6.5 UI Structure (sidebar)

```
┌──────────────────────┐
│  Folders             │
│  ──────────────────  │
│  ● All Scripts  (12) │  ← always first; bullet = selected indicator
│  ──────────────────  │
│  ○ DB Maint      (4) │  ← folder row; drag-over → indigo bg
│  ○ Reporting     (2) │
│  ○ ETL Jobs      (1) │
│  ──────────────────  │
│  [New folder name  ] │  ← inline input (shown when user clicks + button)
│  [✓] [✗]            │
│                      │
│  [+ New Folder]      │  ← bottom button
└──────────────────────┘
```

Each folder row layout:
```
[○ / ●] [folder name or <input>]  [script count]  [✏]  [🗑]
```

- `✏` pencil icon → enters rename mode (replaces name with input)
- `🗑` trash icon → inline confirmation: "Delete? [Yes] [No]" (no modal)
- Drag-over state: `bg-indigo-50 border-l-2 border-indigo-500` highlight

---

## 7. Component: `ScriptCard` — Drag Source

Add `draggable` and `onDragStart` to the existing `ScriptCard`:

```typescript
// Add to ScriptCard props:
interface ScriptCardProps {
  script: Script;
}

// Add to the outer <div>:
<div
  draggable
  onDragStart={(e) => {
    // Store the script ID in the drag event so FolderSidebar can read it on drop
    e.dataTransfer.setData('text/plain', script.id);
    e.dataTransfer.effectAllowed = 'move';
  }}
  className="... cursor-grab active:cursor-grabbing"
>
```

No new props needed — `ScriptCard` reads `script.id` from its existing prop.

---

## 8. Updated Component: `ScriptList`

### 8.1 Updated Props

```typescript
interface ScriptListProps {
  initialScripts: Script[];
  initialFolders: Folder[];    // NEW
}
```

### 8.2 New State

```typescript
const [folders, setFolders] = useState<Folder[]>(initialFolders);
const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
// null = "All Scripts" view
```

### 8.3 Folder-filter Logic

Applied before the existing type-tab and search filters:

```typescript
const filteredByFolder = useMemo(() => {
  if (selectedFolderId === null) return initialScripts;         // All Scripts
  return initialScripts.filter(s => s.folder_id === selectedFolderId);
}, [selectedFolderId, initialScripts]);

// Then filteredByFolder feeds into the existing tab + search filter
// (replaces the current `initialScripts` reference in that useMemo)
```

### 8.4 Script Assignment Handler

```typescript
async function handleScriptDropped(scriptId: string, folderId: string) {
  const { error } = await supabase
    .from('scripts')
    .update({ folder_id: folderId })
    .eq('id', scriptId);
  if (!error) router.refresh();  // re-fetch server data so folder_id is updated
}
```

### 8.5 Updated Return Layout

`ScriptList` changes from a single-column div to a two-column flex layout:

```tsx
return (
  <DropZone onFilesDropped={handleFilesDropped}>
    {importQueue.length > 0 && <FileImportQueue ... />}

    <div className="flex gap-6">

      {/* LEFT: Folder sidebar — fixed ~200px */}
      <aside className="w-48 flex-shrink-0">
        <FolderSidebar
          folders={folders}
          selectedFolderId={selectedFolderId}
          onSelectFolder={setSelectedFolderId}
          onScriptDropped={handleScriptDropped}
          onFoldersChanged={setFolders}
        />
      </aside>

      {/* RIGHT: Existing list content */}
      <div className="flex-1 min-w-0">
        {/* drop zone hint */}
        {/* search bar */}
        {/* type tabs */}
        {/* script cards */}
        {/* result count */}
      </div>

    </div>
  </DropZone>
);
```

---

## 9. Edit Script Page — Folder Dropdown

Add a folder selector to `app/(app)/scripts/[id]/edit/page.tsx`.

Since this page is already a client component that fetches data via `useEffect`, add a second `useEffect` to load folders:

```typescript
// In EditScriptPage:
const [folders, setFolders] = useState<Folder[]>([]);

useEffect(() => {
  async function fetchFolders() {
    const { data } = await supabase.from('folders')
      .select('id, name').eq('is_deleted', false).order('name');
    setFolders((data ?? []) as Folder[]);
  }
  fetchFolders();
}, []);
```

Pass `folders` to `ScriptForm` as a new optional prop:

```typescript
// ScriptForm gets an optional new prop:
interface ScriptFormProps {
  ...existing props...
  folders?: Folder[];          // optional — only shown if provided
  initialFolderId?: string | null;  // pre-selected folder
}
```

The `ScriptForm` renders a new "Folder" select when `folders` is provided:

```tsx
{folders && folders.length > 0 && (
  <div>
    <label>Folder</label>
    <select value={folderId ?? ''} onChange={(e) => setFolderId(e.target.value || null)}>
      <option value="">— None (Unfiled) —</option>
      {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  </div>
)}
```

`CreateScriptInput` and the edit `handleSubmit` both include `folder_id` in the update payload.

---

## 10. State Flow: Drag Script → Folder

```
User grabs ScriptCard
        │
onDragStart → dataTransfer.setData('text/plain', script.id)
        │
User hovers over FolderSidebar folder row
        │
FolderSidebar.onDragOver → setDragOverFolderId(folderId) → highlight
        │
User releases (drop)
        │
FolderSidebar.onDrop
  → scriptId = dataTransfer.getData('text/plain')
  → setDragOverFolderId(null)
  → call onScriptDropped(scriptId, folderId)
        │
ScriptList.handleScriptDropped
  → supabase.update({ folder_id: folderId }).eq('id', scriptId)
  → router.refresh()  ← server re-fetches; script.folder_id is now updated
        │
If selectedFolderId is set (user is in a folder view):
  → the dragged script disappears from the current filtered list
If selectedFolderId is null (All Scripts):
  → script stays visible (it's still active)
```

---

## 11. Folder Structure Changes

```diff
 components/
+├── FolderSidebar.tsx      ← NEW: folder list, CRUD, drop targets
 ├── ScriptList.tsx         ← modified: add folders state + sidebar layout
 ├── ScriptCard.tsx         ← modified: add draggable + onDragStart
 ├── ScriptForm.tsx         ← modified: add optional folders prop + folderId field
 ...

 types/
 └── script.ts              ← append: Folder, CreateFolderInput; add folder_id to Script

 app/(app)/
 └── page.tsx               ← modified: also fetch folders; pass initialFolders to ScriptList
 └── scripts/[id]/
     └── edit/page.tsx      ← modified: fetch folders, pass to ScriptForm

 supabase/
 └── schema.sql             ← add folders migration SQL (as a comment block or separate file)
```

---

## 12. Implementation Order

| Step | Task | Files |
|------|------|-------|
| 1 | Run DB migration SQL in Supabase | Supabase SQL Editor |
| 2 | Append `Folder`, `CreateFolderInput` types; add `folder_id` to `Script` | `types/script.ts` |
| 3 | Build `FolderSidebar` component | `components/FolderSidebar.tsx` |
| 4 | Update `ScriptCard` — add `draggable` + `onDragStart` | `components/ScriptCard.tsx` |
| 5 | Update `ScriptList` — add `initialFolders` prop, sidebar layout, `handleScriptDropped` | `components/ScriptList.tsx` |
| 6 | Update `app/(app)/page.tsx` — fetch folders in parallel, pass to `ScriptList` | `app/(app)/page.tsx` |
| 7 | Update `ScriptForm` — add optional `folders` + `initialFolderId` props | `components/ScriptForm.tsx` |
| 8 | Update Edit page — fetch folders, pass to `ScriptForm` | `app/(app)/scripts/[id]/edit/page.tsx` |
| 9 | Manual test: create folder, drag script in, verify DB update | — |
| 10 | Manual test: rename folder, delete folder (scripts become unfiled) | — |

---

## 13. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Create a named folder | `FolderSidebar.handleCreateFolder` → `supabase.insert` |
| AC-02 | Folder appears in sidebar immediately | `onFoldersChanged` callback → `setFolders` in `ScriptList` |
| AC-03 | Click folder → filter script list | `onSelectFolder(folderId)` → `selectedFolderId` state → `filteredByFolder` |
| AC-04 | "All Scripts" shows everything | `selectedFolderId === null` → no folder filter applied |
| AC-05 | Drag ScriptCard onto folder → reassigned in DB | `ScriptCard` drag source + `FolderSidebar` drop target + `handleScriptDropped` |
| AC-06 | Script disappears from folder view after drop | `router.refresh()` reloads server data; `filteredByFolder` re-evaluates |
| AC-07 | Rename folder inline | `FolderSidebar` `editingFolderId` state + `handleRenameConfirm` |
| AC-08 | Delete folder → scripts become Unfiled | Supabase `ON DELETE SET NULL` FK constraint |
| AC-09 | Edit form has folder dropdown | `ScriptForm` optional `folders` prop + select element |
| AC-10 | Folder count badge accurate | Derived in `FolderSidebar` from `folders` + script counts passed via prop or computed from `initialScripts` |

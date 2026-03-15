# Design: Nested Folders (Child Folders & Folder Move)

**Feature**: nested-folders
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**References**: `docs/01-plan/features/nested-folders.plan.md`

---

## 1. Architecture Overview

```
app/(app)/page.tsx  (server — unchanged; already fetches all folders)
  └── ScriptList.tsx  (client — adds tree-building + descendant-aware counts)
        └── FolderSidebar.tsx  (client — refactored: flat list → tree renderer)
              └── FolderTreeNode.tsx  (client — NEW: renders one node + its children recursively)
```

**Key change**: the flat `folders[]` array is converted to a `FolderNode[]` tree entirely on the
client side inside `ScriptList`, then passed into `FolderSidebar`. No additional Supabase queries
are needed — all folders are already fetched in the initial page load.

**State authority** (unchanged):
- `ScriptList` owns `folders`, `selectedFolderId`, `scripts`
- `FolderSidebar` receives them via props and calls back via `onFoldersChanged`, `onSelectFolder`

---

## 2. Database Migration

Run this SQL in the Supabase SQL Editor **after** the existing schema (folders table already exists):

```sql
-- ============================================================
-- nested-folders migration
-- Adds parent_id self-reference to the folders table.
-- ============================================================

-- Add the parent_id column.
-- NULL means the folder is at the root level.
-- ON DELETE SET NULL: if a parent folder is ever hard-deleted,
--   its children fall back to root rather than being deleted.
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS parent_id UUID
  REFERENCES folders(id)
  ON DELETE SET NULL;

-- Index for fast "give me all children of folder X" queries
CREATE INDEX IF NOT EXISTS idx_folders_parent_id ON folders (parent_id);
```

No changes to the `scripts` table — scripts still reference a single `folder_id`
(the folder they're directly assigned to, which may be a root or child folder).

---

## 3. TypeScript Types

### 3.1 Update `Folder` interface in `types/script.ts`

```typescript
export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;   // ← NEW: null = root level, string = child of that folder
  created_by: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}
```

### 3.2 Add `FolderNode` type to `types/script.ts`

```typescript
/**
 * FolderNode — a Folder enriched with its children and depth level.
 * Built client-side by buildFolderTree(); never stored in Supabase.
 * depth 0 = root, depth 1 = first child level (max supported in MVP UI).
 */
export interface FolderNode extends Folder {
  children: FolderNode[];
  depth: number;
}
```

### 3.3 Update `CreateFolderInput` in `types/script.ts`

```typescript
export type CreateFolderInput = {
  name: string;
  parent_id?: string | null;   // ← NEW: optional; undefined/null = root
};
```

---

## 4. Tree-Building Algorithm

A pure utility function placed in `lib/folderTree.ts`:

```typescript
/**
 * buildFolderTree
 *
 * Converts a flat array of Folder objects (as returned by Supabase) into
 * a nested FolderNode tree, sorted alphabetically within each level.
 *
 * Example input:  [{ id: 'A', parent_id: null }, { id: 'B', parent_id: 'A' }]
 * Example output: [{ ...A, depth: 0, children: [{ ...B, depth: 1, children: [] }] }]
 *
 * Time complexity: O(n) — one pass to build a map, one pass to link children.
 */
export function buildFolderTree(folders: Folder[]): FolderNode[] {
  // Step 1: Create a map of id → FolderNode for O(1) lookup
  const nodeMap = new Map<string, FolderNode>();
  for (const folder of folders) {
    nodeMap.set(folder.id, { ...folder, children: [], depth: 0 });
  }

  // Step 2: Link each node to its parent; collect root nodes
  const roots: FolderNode[] = [];
  for (const node of nodeMap.values()) {
    if (node.parent_id && nodeMap.has(node.parent_id)) {
      const parent = nodeMap.get(node.parent_id)!;
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      roots.push(node);  // null parent_id or orphan → root level
    }
  }

  // Step 3: Sort alphabetically at every level
  function sortNodes(nodes: FolderNode[]): FolderNode[] {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) sortNodes(node.children);
    return nodes;
  }

  return sortNodes(roots);
}

/**
 * flattenTree
 *
 * Returns all nodes from the tree in depth-first order with correct depth values.
 * Used for rendering the sidebar list from a tree structure.
 */
export function flattenTree(nodes: FolderNode[]): FolderNode[] {
  const result: FolderNode[] = [];
  function walk(nodes: FolderNode[]) {
    for (const node of nodes) {
      result.push(node);
      walk(node.children);
    }
  }
  walk(nodes);
  return result;
}

/**
 * getDescendantIds
 *
 * Returns all descendant folder IDs (children, grandchildren, etc.)
 * of a given folder, given the flat folder array.
 * Used for:
 *   - script count roll-up (parent badge includes descendants)
 *   - circular reference guard (can't move A under its own descendant)
 */
export function getDescendantIds(folderId: string, folders: Folder[]): string[] {
  const result: string[] = [];
  const queue = [folderId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = folders.filter(f => f.parent_id === current);
    for (const child of children) {
      result.push(child.id);
      queue.push(child.id);
    }
  }
  return result;
}
```

---

## 5. Updated Script Count Logic in `ScriptList`

The `scriptCountByFolder` computation must include descendant scripts:

```typescript
// lib/folderTree.ts also exports:
export function buildScriptCountByFolder(
  scripts: Script[],
  folders: Folder[],
): Record<string, number> {
  // Step 1: Count direct assignments
  const direct: Record<string, number> = {};
  for (const s of scripts) {
    if (s.folder_id) {
      direct[s.folder_id] = (direct[s.folder_id] ?? 0) + 1;
    }
  }

  // Step 2: Roll up to parents
  const totals: Record<string, number> = { ...direct };
  for (const folder of folders) {
    if (!folder.parent_id) continue; // root: nothing to roll up to
    // Add this folder's direct count to its parent's total
    totals[folder.parent_id] = (totals[folder.parent_id] ?? 0) + (direct[folder.id] ?? 0);
  }

  // Note: for deeper nesting (3+ levels), a recursive pass would be needed.
  // For MVP 2-level limit, one pass over children is sufficient.
  return totals;
}
```

In `ScriptList`, replace the existing `scriptCountByFolder` useMemo:

```typescript
const scriptCountByFolder = useMemo(
  () => buildScriptCountByFolder(tabFilteredAll, folders),
  [tabFilteredAll, folders],
);
```

Also update `folderFilteredScripts` to include descendant scripts when a parent folder is selected:

```typescript
const folderFilteredScripts = useMemo(() => {
  if (selectedFolderId === null) return initialScripts;

  // Get all descendant IDs (children of the selected folder)
  const descendantIds = getDescendantIds(selectedFolderId, folders);
  const relevantIds = new Set([selectedFolderId, ...descendantIds]);

  return initialScripts.filter(s => s.folder_id !== null && relevantIds.has(s.folder_id));
}, [selectedFolderId, folders, initialScripts]);
```

---

## 6. Updated `FolderSidebar` Props

```typescript
interface FolderSidebarProps {
  /** Flat list of active folders from Supabase (ScriptList passes this directly) */
  folders: Folder[];

  /** The currently selected folder UUID, or null for "All Scripts" */
  selectedFolderId: string | null;

  /** Count of scripts per folder (includes descendants — computed by ScriptList) */
  scriptCountByFolder: Record<string, number>;

  /** Total script count for the "All Scripts" row (respects active type tab) */
  totalScriptCount: number;

  /** Called when the user clicks a folder or "All Scripts" */
  onSelectFolder: (folderId: string | null) => void;

  /** Called when a ScriptCard is dropped onto a folder */
  onScriptDropped: (scriptId: string, targetFolderId: string) => void;

  /** Called after any folder CRUD (create/rename/delete/move) with updated list */
  onFoldersChanged: (updatedFolders: Folder[]) => void;
}
```

Props unchanged from the current implementation except `scriptCountByFolder` is now passed in
(currently computed inside `FolderSidebar` — moving it to `ScriptList` so the descendant logic
can access `folders` without prop-drilling).

---

## 7. FolderSidebar Internal State (additions)

```typescript
// ── Existing state (unchanged) ────────────────────────────────────────────
const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
const [showNewInput, setShowNewInput] = useState(false);
const [newFolderName, setNewFolderName] = useState('');
const [isCreating, setIsCreating] = useState(false);
const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
const [editingName, setEditingName] = useState('');
const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
const [deleteOption, setDeleteOption] = useState<DeleteOption>('folder-only');

// ── New state for nested folders ──────────────────────────────────────────

/** The folder under which the next inline "New Folder" input will create a child.
 *  null = creating a root folder (existing "+ New Folder" button behaviour). */
const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);

/** Set of folder IDs that are currently collapsed in the sidebar tree. */
const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(new Set());

/** ID of the folder being dragged (for folder-move drag). null when not dragging a folder. */
const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
```

---

## 8. Drag Protocol

Two distinct drag types share the same drop targets (folder rows):

| Drag source | `dataTransfer` key | Value | Action on drop |
|-------------|-------------------|-------|----------------|
| `ScriptCard` (existing) | `text/plain` | Script UUID | Assign script to folder |
| Folder row drag handle (new) | `application/x-folder-id` | Folder UUID | Move folder under target |

### 8.1 Folder Drag Source

Each folder row gets a drag handle icon (six-dots / grip). Dragging the handle starts a folder drag:

```typescript
function handleFolderDragStart(e: React.DragEvent, folderId: string) {
  e.dataTransfer.setData('application/x-folder-id', folderId);
  e.dataTransfer.effectAllowed = 'move';
  setDraggingFolderId(folderId);
}

function handleFolderDragEnd() {
  setDraggingFolderId(null);
}
```

### 8.2 Drop Handler (folder row — unified)

```typescript
async function handleDrop(e: React.DragEvent, targetFolderId: string) {
  e.preventDefault();
  setDragOverFolderId(null);

  // Check which drag type this is
  const folderIdBeingMoved = e.dataTransfer.getData('application/x-folder-id');
  const scriptId = e.dataTransfer.getData('text/plain');

  if (folderIdBeingMoved) {
    // ── Folder move ─────────────────────────────────────────────────
    await handleMoveFolder(folderIdBeingMoved, targetFolderId);
  } else if (scriptId) {
    // ── Script assignment (existing behaviour) ──────────────────────
    onScriptDropped(scriptId, targetFolderId);
  }
}
```

### 8.3 Folder Move Handler

```typescript
async function handleMoveFolder(folderId: string, newParentId: string) {
  // Guard 1: Can't move a folder onto itself
  if (folderId === newParentId) return;

  // Guard 2: Can't move a folder under one of its own descendants (circular ref)
  const descendantIds = getDescendantIds(folderId, folders);
  if (descendantIds.includes(newParentId)) return;

  // Guard 3: Enforce MVP 2-level limit — target must be a root folder (depth 0)
  const targetFolder = folders.find(f => f.id === newParentId);
  if (!targetFolder || targetFolder.parent_id !== null) return;

  // Guard 4: Source folder must be a root or depth-1 folder
  const sourceFolder = folders.find(f => f.id === folderId);
  if (!sourceFolder) return;

  const { error } = await supabase
    .from('folders')
    .update({ parent_id: newParentId })
    .eq('id', folderId);

  if (!error) {
    onFoldersChanged(
      folders.map(f => f.id === folderId ? { ...f, parent_id: newParentId } : f)
    );
    // If the moved folder was selected, keep it selected
  }
}
```

### 8.4 Move Folder to Root

A "Move to root" action appears in the hover actions of depth-1 folders (children):

```typescript
async function handleMoveToRoot(folderId: string) {
  const { error } = await supabase
    .from('folders')
    .update({ parent_id: null })
    .eq('id', folderId);

  if (!error) {
    onFoldersChanged(
      folders.map(f => f.id === folderId ? { ...f, parent_id: null } : f)
    );
  }
}
```

---

## 9. Create Child Folder

A small "+" icon appears on hover next to root-level folder rows (hidden for depth-1 to enforce
2-level limit). Clicking it opens the same inline input used for root folder creation but saves
with `parent_id` set:

```typescript
function handleShowChildInput(parentFolderId: string) {
  setNewFolderParentId(parentFolderId);   // which parent this child belongs to
  setShowNewInput(true);
  setNewFolderName('');
  setTimeout(() => newInputRef.current?.focus(), 0);
}

async function handleCreateFolder() {
  const trimmed = newFolderName.trim();
  if (!trimmed) { setShowNewInput(false); return; }

  setIsCreating(true);
  const { data, error } = await supabase
    .from('folders')
    .insert({
      name: trimmed,
      created_by: DEFAULT_USER,
      parent_id: newFolderParentId ?? null,   // null = root, string = child
    })
    .select('*')
    .single();

  if (!error && data) {
    const updated = [...folders, data as Folder].sort((a, b) => a.name.localeCompare(b.name));
    onFoldersChanged(updated);
  }

  setIsCreating(false);
  setShowNewInput(false);
  setNewFolderName('');
  setNewFolderParentId(null);
}
```

The inline input renders **below the parent folder row** (not at the bottom of the list) when
`newFolderParentId` is set, so the user sees the new child appear in context.

---

## 10. Extended Delete Confirmation

When a folder being deleted has children, a third button appears:

```typescript
type DeleteOption = 'folder-only' | 'folder-and-scripts' | 'folder-scripts-and-children';

async function executeDelete(folderId: string, option: DeleteOption) {
  const descendantIds = getDescendantIds(folderId, folders);

  // Step 1: Always soft-delete the target folder
  await supabase.from('folders').update({ is_deleted: true }).eq('id', folderId);

  if (option === 'folder-and-scripts' || option === 'folder-scripts-and-children') {
    // Soft-delete scripts directly in the target folder
    await supabase.from('scripts').update({ is_deleted: true }).eq('folder_id', folderId);
  }

  if (option === 'folder-scripts-and-children' && descendantIds.length > 0) {
    // Soft-delete all descendant folders
    await supabase.from('folders').update({ is_deleted: true }).in('id', descendantIds);
    // Soft-delete scripts in descendant folders
    await supabase.from('scripts').update({ is_deleted: true }).in('folder_id', descendantIds);
  } else if (descendantIds.length > 0) {
    // Move orphaned children to root (for folder-only and folder-and-scripts)
    await supabase.from('folders').update({ parent_id: null }).in('id', descendantIds.filter(
      id => folders.find(f => f.id === id)?.parent_id === folderId
    ));
  }

  // Update local state
  const idsToRemove = new Set([folderId]);
  if (option === 'folder-scripts-and-children') descendantIds.forEach(id => idsToRemove.add(id));

  onFoldersChanged(
    folders
      .filter(f => !idsToRemove.has(f.id))
      .map(f => f.parent_id === folderId ? { ...f, parent_id: null } : f)
  );

  if (selectedFolderId && idsToRemove.has(selectedFolderId)) {
    onSelectFolder(null);
  }

  setDeletingFolderId(null);
  setDeleteOption('folder-only');
}
```

### Delete Confirmation UI

```
Delete folder "Finance"?
This folder has 2 sub-folders.

[ Delete folder only           ]  ← children move to root; scripts stay
[ Delete folder and scripts    ]  ← same but scripts in this folder deleted
[ Delete everything            ]  ← folder + children + all their scripts
[ Cancel ]
```

---

## 11. Sidebar Tree Rendering

`FolderSidebar` uses `buildFolderTree` + `flattenTree` to get an ordered flat list with depth
values, then renders each node with indentation based on `depth`:

```typescript
// Inside FolderSidebar render:
const folderTree = useMemo(() => buildFolderTree(folders), [folders]);
const flatNodes = useMemo(() => flattenTree(folderTree), [folderTree]);
```

Each rendered node:

```tsx
{flatNodes.map((node) => {
  const isCollapsed = collapsedFolderIds.has(node.id);

  // Skip child nodes whose parent is collapsed
  if (node.depth > 0) {
    const parentNode = flatNodes.find(n => n.id === node.parent_id);
    if (parentNode && collapsedFolderIds.has(parentNode.id)) return null;
  }

  return (
    <div
      key={node.id}
      style={{ paddingLeft: `${node.depth * 12}px` }}   // 12px per level
      // drag-over, drag source, drop target handlers...
    >
      {/* Collapse toggle (only for nodes with children) */}
      {node.children.length > 0 && (
        <button onClick={() => toggleCollapse(node.id)}>
          {isCollapsed ? '▶' : '▼'}
        </button>
      )}

      {/* Folder name / rename input */}
      {/* Badge */}
      {/* Hover actions: rename, delete, + (add child — root only), move-to-root (child only), drag handle */}
    </div>
  );
})}
```

---

## 12. Sidebar Layout Wireframe

```
┌──────────────────────────────┐
│  Folders                     │
│                              │
│  All Scripts            (24) │
│  ──────────────────────────  │
│  ⠿ ▼ Finance           (10) │  ← ⠿ = drag handle; ▼ = expanded
│  ⠿    Reports           (4) │  ← indented 12px; "move to root" icon on hover
│  ⠿    ETL Jobs          (3) │
│  ⠿    Admin             (3) │
│  ⠿ ▶ HR                 (7) │  ← collapsed; click ▶ to expand
│  ⠿   Infrastructure     (5) │  ← root, no children
│  ──────────────────────────  │
│  + New Folder                │
└──────────────────────────────┘

Hover state on root folder row:
│  ⠿ ▼ Finance  (10)  [✏] [+] [🗑] │
                        ↑
                   "Add child folder"

Hover state on child folder row:
│  ⠿    Reports  (4)  [✏] [↑] [🗑] │
                        ↑
                   "Move to root"
```

---

## 13. New Utility File: `lib/folderTree.ts`

```typescript
// lib/folderTree.ts
// Pure functions for building and traversing the folder tree client-side.
// No Supabase calls — works on the flat Folder[] array from props.

import type { Folder, FolderNode } from '@/types/script';

export function buildFolderTree(folders: Folder[]): FolderNode[] { ... }
export function flattenTree(nodes: FolderNode[]): FolderNode[] { ... }
export function getDescendantIds(folderId: string, folders: Folder[]): string[] { ... }
export function buildScriptCountByFolder(
  scripts: Script[],
  folders: Folder[],
): Record<string, number> { ... }
```

---

## 14. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `supabase/schema.sql` | Append | Add `parent_id` column + index |
| `types/script.ts` | Modify | Add `parent_id` to `Folder`; add `FolderNode`, update `CreateFolderInput` |
| `lib/folderTree.ts` | **New** | `buildFolderTree`, `flattenTree`, `getDescendantIds`, `buildScriptCountByFolder` |
| `components/FolderSidebar.tsx` | Refactor | Tree rendering, child create, folder drag-move, collapse/expand, extended delete |
| `components/ScriptList.tsx` | Modify | Use `buildScriptCountByFolder` + `getDescendantIds` for folder-filtered scripts |
| `app/(app)/page.tsx` | No change | Already fetches all folders with `select('*')` |

---

## 15. Implementation Order

| Step | Task | File(s) |
|------|------|---------|
| 1 | Run migration SQL in Supabase | Supabase SQL Editor |
| 2 | Add `parent_id` to `Folder`; add `FolderNode`; update `CreateFolderInput` | `types/script.ts` |
| 3 | Create `lib/folderTree.ts` with all 4 utility functions | `lib/folderTree.ts` |
| 4 | Update `ScriptList` — import `buildScriptCountByFolder` + `getDescendantIds`; update `scriptCountByFolder` useMemo; update `folderFilteredScripts` useMemo | `components/ScriptList.tsx` |
| 5 | Refactor `FolderSidebar` — add new state; add folder drag source/handler; update create to support `parent_id`; add collapse/expand; add tree rendering with `flattenTree`; extend delete confirmation | `components/FolderSidebar.tsx` |
| 6 | Manual test: create root folder, create child under it, select parent → see both folders' scripts | — |
| 7 | Manual test: drag folder A onto folder B → A becomes child of B | — |
| 8 | Manual test: move child back to root | — |
| 9 | Manual test: delete parent folder with children — verify options work correctly | — |
| 10 | Manual test: collapse/expand a parent in the sidebar | — |

---

## 16. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Create child folder via "+" on root folder | `handleShowChildInput(parentId)` → `handleCreateFolder` with `parent_id` |
| AC-02 | Child appears indented under parent | `flattenTree` + `style={{ paddingLeft }}` based on `depth` |
| AC-03 | Selecting parent shows own + descendant scripts | `folderFilteredScripts` uses `getDescendantIds` + `Set` membership test |
| AC-04 | Drag folder onto folder → becomes child | `handleDrop` reads `application/x-folder-id` → `handleMoveFolder` |
| AC-05 | Can't drop folder onto itself or descendant | Guards in `handleMoveFolder` |
| AC-06 | Move child back to root | `handleMoveToRoot` → `parent_id = null` |
| AC-07 | Parent badge includes descendant scripts | `buildScriptCountByFolder` rolls up child counts |
| AC-08 | Collapse/expand parent in sidebar | `collapsedFolderIds` Set; collapsed children skipped in render |
| AC-09 | Extended delete when folder has children | `DeleteOption` third value; `executeDelete` handles children |
| AC-10 | "+" hidden on child folders (2-level limit) | Guard: `node.depth === 0` required to show "+" icon |
| AC-11 | Script-to-folder drag still works unchanged | `handleDrop` checks `text/plain` first; delegates to `onScriptDropped` |

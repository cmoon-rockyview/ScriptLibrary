# Design: Folder Contents View (Child Folders in Right Panel)

**Feature**: folder-contents-view
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Source**: Plan `docs/01-plan/features/folder-contents-view.plan.md`

---

## 1. Affected Files

| File | Change Type |
|------|-------------|
| `components/FolderCard.tsx` | **New** — folder card for the right content panel |
| `components/ScriptList.tsx` | **Modify** — 4 targeted changes (see §3) |

No other files change. No schema changes. No new lib functions needed.

---

## 2. New Component: `components/FolderCard.tsx`

### 2.1 Props interface

```typescript
interface FolderCardProps {
  /** The folder to display */
  folder: Folder;

  /** Total scripts in this folder including descendants (from scriptCountByFolder) */
  scriptCount: number;

  /** Called when the card is clicked — parent sets selectedFolderId */
  onClick: () => void;
}
```

### 2.2 Full component

```tsx
/**
 * components/FolderCard.tsx
 *
 * Displays one virtual folder as a clickable card in the right-side content area.
 * Shown when the user has selected a parent folder that has child folders.
 * Clicking the card navigates into the folder (calls onClick, which calls
 * handleSelectFolder in ScriptList).
 *
 * Intentionally mirrors the visual style of ScriptCard (same border, radius,
 * hover effects) so both types of rows feel consistent.
 */

import type { Folder } from '@/types/script';

interface FolderCardProps {
  folder: Folder;
  scriptCount: number;
  onClick: () => void;
}

export default function FolderCard({ folder, scriptCount, onClick }: FolderCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full bg-white border border-slate-200 rounded-xl px-5 py-3.5 hover:shadow-md hover:border-indigo-200 hover:-translate-y-0.5 transition-all duration-200 text-left flex items-center gap-3"
    >
      {/* Folder icon */}
      <span className="text-indigo-400 flex-shrink-0 text-base">📁</span>

      {/* Folder name */}
      <span className="flex-1 font-semibold text-sm text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
        {folder.name}
      </span>

      {/* Script count badge */}
      <span className="text-xs text-slate-400 flex-shrink-0 bg-slate-100 px-2 py-0.5 rounded-full">
        {scriptCount} script{scriptCount !== 1 ? 's' : ''}
      </span>

      {/* Right chevron — indicates this card is clickable / navigable */}
      <svg
        className="w-4 h-4 text-slate-300 flex-shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}
```

---

## 3. Changes to `components/ScriptList.tsx`

### 3.1 Change 1 — Add FolderCard import

**Add** to the import block (after the existing component imports):

```typescript
import FolderCard from '@/components/FolderCard';
```

### 3.2 Change 2 — Remove unused `getDescendantIds` import

`getDescendantIds` is currently imported from `@/lib/folderTree` and used only in
`folderFilteredScripts`. After the filter change below it is no longer needed here.

**Before**:
```typescript
import { buildScriptCountByFolder, getDescendantIds } from '@/lib/folderTree';
```

**After**:
```typescript
import { buildScriptCountByFolder } from '@/lib/folderTree';
```

### 3.3 Change 3 — Replace `folderFilteredScripts` (drill-down filter)

**Before** (lines ~158–166 in ScriptList.tsx):
```typescript
const folderFilteredScripts = useMemo(() => {
  if (selectedFolderId === null) return initialScripts;
  // Include the selected folder itself plus all child/grandchild folders
  const descendantIds = getDescendantIds(selectedFolderId, folders);
  const relevantIds = new Set([selectedFolderId, ...descendantIds]);
  return initialScripts.filter(
    (s) => s.folder_id !== null && relevantIds.has(s.folder_id),
  );
}, [selectedFolderId, folders, initialScripts]);
```

**After**:
```typescript
const folderFilteredScripts = useMemo(() => {
  if (selectedFolderId === null) return initialScripts;
  // Drill-down model (feature 7-9/7-10): when a folder is selected, show only
  // the scripts whose folder_id directly matches.  Scripts inside child folders
  // are visible after the user drills into those child folders.
  // "All Scripts" view (selectedFolderId === null) is unchanged — returns everything.
  return initialScripts.filter((s) => s.folder_id === selectedFolderId);
}, [selectedFolderId, initialScripts]);
```

> **Note**: `folders` is removed from the dependency array because the new filter
> no longer uses it.

### 3.4 Change 4 — Compute `directChildFolders`

Add this `useMemo` immediately after the `folderFilteredScripts` block:

```typescript
// ── Direct child folders (for content-area folder cards) ──────────────
// The child folders to show as clickable cards at the top of the content area
// when a folder is selected.  Only direct children — not grandchildren.
// Sorted alphabetically to match sidebar order.
const directChildFolders = useMemo(() => {
  if (selectedFolderId === null) return [];
  return folders
    .filter((f) => f.parent_id === selectedFolderId)
    .sort((a, b) => a.name.localeCompare(b.name));
}, [selectedFolderId, folders]);
```

### 3.5 Change 5 — Render FolderCard list in the right panel

**Location**: Inside the right panel `<div className="flex-1 min-w-0">`, just before the
search bar `<div className="mb-4">`.

**Before** (the right panel content starts with the drop zone hint, then search bar):
```tsx
{/* Search bar */}
<div className="mb-4">
  <SearchBar onSearch={handleSearch} />
</div>
```

**After** (add FolderCard section between the drop-zone hint and the search bar):
```tsx
{/* ── Child folder cards (feature 7-9/7-10) ──────────────────────────
    Shown when the selected folder has direct child folders.
    Each card navigates into that child folder on click.               */}
{directChildFolders.length > 0 && (
  <div className="mb-4">
    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2 px-1">
      Sub-folders
    </p>
    <div className="flex flex-col gap-1.5">
      {directChildFolders.map((folder) => (
        <FolderCard
          key={folder.id}
          folder={folder}
          scriptCount={scriptCountByFolder[folder.id] ?? 0}
          onClick={() => handleSelectFolder(folder.id)}
        />
      ))}
    </div>
  </div>
)}

{/* Search bar */}
<div className="mb-4">
  <SearchBar onSearch={handleSearch} />
</div>
```

### 3.6 Change 6 — Update empty state message for folders with children

**Location**: Inside the existing empty-state block (`filteredScripts.length === 0`).

**Before**:
```tsx
{folderFilteredScripts.length === 0 ? (
  <>
    <p className="font-medium text-slate-700">
      {selectedFolderId ? 'No scripts in this folder' : 'No scripts yet'}
    </p>
    <p className="text-sm mt-1">
      {selectedFolderId
        ? 'Drag a script card onto this folder to add scripts here.'
        : 'Click "+ Add Script" to save your first script.'}
    </p>
  </>
```

**After**:
```tsx
{folderFilteredScripts.length === 0 ? (
  <>
    <p className="font-medium text-slate-700">
      {selectedFolderId ? 'No scripts in this folder' : 'No scripts yet'}
    </p>
    <p className="text-sm mt-1">
      {selectedFolderId && directChildFolders.length > 0
        ? 'Scripts are in the sub-folders above. Drag a script here to add one directly.'
        : selectedFolderId
        ? 'Drag a script card onto this folder to add scripts here.'
        : 'Click "+ Add Script" to save your first script.'}
    </p>
  </>
```

---

## 4. Behaviour Matrix

| `selectedFolderId` | Has child folders | Has direct scripts | Right panel shows |
|---|---|---|---|
| `null` (All Scripts) | — | — | All scripts (unchanged) |
| folder X | No | No | Empty state: "No scripts in this folder" |
| folder X | No | Yes | Script cards only |
| folder X | Yes | No | Folder cards + empty state: "Scripts are in the sub-folders above…" |
| folder X | Yes | Yes | Folder cards + script cards |

---

## 5. `scriptCountByFolder` is Unchanged

`scriptCountByFolder` is still derived from `tabFilteredAll` (all scripts matching
the active tab, across ALL folders). This means:

- **Sidebar badges** still show rolled-up counts (parent badge = direct + children).
- **FolderCard counts** in the right panel also show rolled-up counts, giving the
  user a sense of total content inside the sub-folder before drilling in.

This is intentional — the counts are a navigation aid, not a reflection of what is
currently visible in the script list.

---

## 6. `tabFilteredAll` is Unchanged

`tabFilteredAll` is computed from `initialScripts` filtered by `activeTab` with no
folder filter. It continues to drive sidebar badge counts. No change needed.

---

## 7. Acceptance Criteria Traceability

| AC | Covered by |
|----|-----------|
| AC-01 Folder cards shown when child folders exist | §3.5 FolderCard rendering + §3.4 `directChildFolders` |
| AC-02 Clicking card navigates into child folder | §3.5 `onClick={() => handleSelectFolder(folder.id)}` |
| AC-03 Direct scripts only shown for selected folder | §3.3 `folderFilteredScripts` drill-down filter |
| AC-04 "All Scripts" unchanged | §3.3 early return `if (selectedFolderId === null)` |
| AC-05 Folder cards show name and count | §2.2 FolderCard JSX (name + count badge) |
| AC-06 No folder card section when no children | §3.5 `directChildFolders.length > 0` guard |
| AC-07 Empty state below folder cards when no direct scripts | §3.6 updated empty state message |
| AC-08 Folder cards sorted alphabetically | §3.4 `.sort((a, b) => a.name.localeCompare(b.name))` |
| AC-09 Sidebar stays in sync | `handleSelectFolder` is the same function used by the sidebar — state is shared |

---

## 8. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and UX model | `folder-contents-view.plan.md` ✅ |
| Design | Exact component and filter changes | This document ✅ |
| Do | Create `FolderCard.tsx`; apply 6 changes to `ScriptList.tsx` | Updated files |
| Check | Gap analysis | `folder-contents-view.analysis.md` |
| Report | Completion report | `folder-contents-view.report.md` |

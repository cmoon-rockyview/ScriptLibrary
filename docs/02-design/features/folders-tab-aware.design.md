# Design: Tab-Aware Folder Navigation

**Feature**: folders-tab-aware
**Phase**: Design
**Date**: 2026-03-13
**Status**: In Progress
**References**: `docs/01-plan/features/folders-tab-aware.plan.md`

---

## 1. Architecture Overview

This is a **pure client-side derived-state change**. No new components, no new Supabase queries, no schema changes.

The only change is:
1. `ScriptList.tsx` — add one new `useMemo` (`tabFilteredAll`) and update two existing `useMemo` values to derive from it.
2. `FolderSidebar.tsx` — skip rendering folder rows where the tab-filtered count is 0 (unless the folder is currently selected).

Everything else in the filtering pipeline, drag-and-drop, and folder CRUD is unchanged.

---

## 2. Change 1: `ScriptList.tsx` — New Derived Value `tabFilteredAll`

### 2.1 What it is

`tabFilteredAll` is `initialScripts` filtered by `activeTab` **only** — the folder filter is deliberately **not** applied.

This represents *"all scripts of the currently selected type, regardless of which folder they are in"*.

```typescript
/**
 * tabFilteredAll — all scripts matching the active Script Type tab,
 * with NO folder filter applied.
 *
 * This is the base used for sidebar badge counts and folder visibility.
 * It tells us: "how many scripts of type X exist per folder?" — which
 * is what the sidebar needs to show accurate, tab-aware counts.
 *
 * When activeTab === 'All', this equals initialScripts (no change).
 */
const tabFilteredAll = useMemo(() => {
  if (activeTab === 'All') return initialScripts;
  return initialScripts.filter((s) => s.script_type === activeTab);
}, [activeTab, initialScripts]);
```

### 2.2 Updated: `scriptCountByFolder`

Change the data source from `initialScripts` → `tabFilteredAll`:

```typescript
// BEFORE (counts all scripts per folder regardless of active tab):
const scriptCountByFolder = useMemo(() => {
  const counts: Record<string, number> = {};
  for (const s of initialScripts) {          // ← was initialScripts
    if (s.folder_id) {
      counts[s.folder_id] = (counts[s.folder_id] ?? 0) + 1;
    }
  }
  return counts;
}, [initialScripts]);

// AFTER (counts only scripts matching the active tab):
const scriptCountByFolder = useMemo(() => {
  const counts: Record<string, number> = {};
  for (const s of tabFilteredAll) {          // ← now tabFilteredAll
    if (s.folder_id) {
      counts[s.folder_id] = (counts[s.folder_id] ?? 0) + 1;
    }
  }
  return counts;
}, [tabFilteredAll]);
```

### 2.3 Updated: `totalScriptCount` (passed to `FolderSidebar`)

Change the "All Scripts" count passed to the sidebar from `initialScripts.length` → `tabFilteredAll.length`:

```typescript
// In the FolderSidebar JSX:

// BEFORE:
totalScriptCount={initialScripts.length}

// AFTER:
totalScriptCount={tabFilteredAll.length}
```

### 2.4 No change to `folderFilteredScripts`

The `folderFilteredScripts` memo continues to derive from `initialScripts` filtered by `selectedFolderId`. This is correct — the folder selection still narrows the full script set before the tab filter applies to it.

```
initialScripts
    ↓ selectedFolderId filter      (folderFilteredScripts — UNCHANGED)
    ↓ activeTab filter
    ↓ searchTerm filter
    → filteredScripts (rendered)   UNCHANGED
```

The `tabFilteredAll` is a **parallel branch** used only for sidebar data — it does not replace any step in the render pipeline.

---

## 3. Change 2: `FolderSidebar.tsx` — Hide Zero-Count Folders

### 3.1 Where the change goes

In the `folders.map(...)` render loop, add a skip condition before rendering each folder row.

### 3.2 Skip logic

```typescript
// In the folders.map() block, before any rendering:
const count = scriptCountByFolder[folder.id] ?? 0;

// Hide this folder row if:
//   - The count for the active tab is 0
//   - AND this folder is not currently selected
//     (keep selected folder visible even if empty, to avoid the folder
//      row disappearing from under the user when they switch tabs)
if (count === 0 && selectedFolderId !== folder.id) {
  return null;
}
```

### 3.3 Full updated folder row block (diff view)

```typescript
// BEFORE — the count is read but never used to hide the row:
{folders.map((folder) => {
  const isSelected   = selectedFolderId === folder.id;
  const isDragTarget = dragOverFolderId === folder.id;
  const isEditing    = editingFolderId === folder.id;
  const isDeleting   = deletingFolderId === folder.id;
  const count        = scriptCountByFolder[folder.id] ?? 0;

  return (
    <div key={folder.id} ...>
      ...
    </div>
  );
})}

// AFTER — add skip condition immediately after count is derived:
{folders.map((folder) => {
  const isSelected   = selectedFolderId === folder.id;
  const isDragTarget = dragOverFolderId === folder.id;
  const isEditing    = editingFolderId === folder.id;
  const isDeleting   = deletingFolderId === folder.id;
  const count        = scriptCountByFolder[folder.id] ?? 0;

  // Hide folders that have no scripts for the current tab,
  // unless this folder is currently selected (don't yank it from under the user).
  if (count === 0 && !isSelected) return null;

  return (
    <div key={folder.id} ...>
      ...  // rest of the row is completely unchanged
    </div>
  );
})}
```

---

## 4. Complete Filtering Diagram (After Change)

```
initialScripts  (all non-deleted scripts, from server)
        │
        ├──────────────────────────────────────────────┐
        │                                              │
        ↓ selectedFolderId filter                      ↓ activeTab filter only
folderFilteredScripts                           tabFilteredAll  ← NEW
        ↓ activeTab filter                             │
tabTypeFiltered                                        ├── scriptCountByFolder
        ↓ searchTerm filter                            └── totalScriptCount
filteredScripts (rendered list)                            (passed to FolderSidebar)
```

---

## 5. Behaviour Table

| Active tab | Selected folder | `tabFilteredAll` content | Sidebar badges | "All Scripts" badge |
|-----------|----------------|--------------------------|---------------|---------------------|
| All | null | all scripts | total per folder | total scripts |
| All | "DB Maint" | all scripts | total per folder | total scripts |
| Python | null | Python scripts only | Python count per folder | total Python scripts |
| Python | "DB Maint" | Python scripts only | Python count per folder | total Python scripts |
| Python | "ETL" (0 Python) | Python scripts only | 0 → row hidden (unless selected) | total Python scripts |

---

## 6. Edge Cases

| Case | Behaviour |
|------|-----------|
| Tab with no scripts at all | All folder rows hidden; "All Scripts" badge shows 0 |
| Selected folder has 0 scripts for active tab | Folder row stays visible, badge shows 0, script list shows "No results found" |
| User switches tab while folder is selected | Folder stays selected; content area may show 0 results; sidebar re-evaluates counts |
| "All" tab | `tabFilteredAll === initialScripts`, sidebar unchanged vs current behaviour |
| Single-script folder, script changes type | Count recalculated reactively via `useMemo` deps on `tabFilteredAll` |

---

## 7. Affected Files

```diff
 components/ScriptList.tsx
   + add tabFilteredAll useMemo (depends on: activeTab, initialScripts)
   ~ scriptCountByFolder: change dependency from initialScripts → tabFilteredAll
   ~ <FolderSidebar totalScriptCount=...>: change from initialScripts.length → tabFilteredAll.length

 components/FolderSidebar.tsx
   ~ folders.map(): add skip condition `if (count === 0 && !isSelected) return null`
```

No other files change.

---

## 8. Implementation Order

| Step | File | Change |
|------|------|--------|
| 1 | `components/ScriptList.tsx` | Add `tabFilteredAll` useMemo after the `folders`/`selectedFolderId` state declarations |
| 2 | `components/ScriptList.tsx` | Update `scriptCountByFolder` useMemo dependency from `initialScripts` → `tabFilteredAll` |
| 3 | `components/ScriptList.tsx` | Update `totalScriptCount` prop on `<FolderSidebar>` from `initialScripts.length` → `tabFilteredAll.length` |
| 4 | `components/FolderSidebar.tsx` | Add `if (count === 0 && !isSelected) return null` inside `folders.map()` |
| 5 | Manual test: "All" tab → counts unchanged | — |
| 6 | Manual test: "Python" tab → only Python counts shown, empty folders hidden | — |
| 7 | Manual test: select a folder with no scripts in tab → stays visible with badge 0 | — |

---

## 9. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Folder badges show only scripts of active type | `scriptCountByFolder` now derives from `tabFilteredAll` |
| AC-02 | Folders with 0 scripts for active type are hidden | `if (count === 0 && !isSelected) return null` in `FolderSidebar.map()` |
| AC-03 | "All Scripts" badge reflects active type count | `totalScriptCount={tabFilteredAll.length}` |
| AC-04 | "All" tab → unchanged behaviour | `tabFilteredAll === initialScripts` when `activeTab === 'All'` |
| AC-05 | Folder + tab intersection shown correctly | Existing `folderFilteredScripts` → tab filter pipeline unchanged |
| AC-06 | Selected folder with 0 count stays visible | `!isSelected` condition in hide logic |
| AC-07 | Switching tabs does not reset folder selection | `selectedFolderId` state not touched by tab change |
| AC-08 | CRUD / drag-drop unaffected | Only `useMemo` derived values changed; no handler or Supabase logic touched |

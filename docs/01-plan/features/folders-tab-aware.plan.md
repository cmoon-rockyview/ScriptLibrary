# Plan: Tab-Aware Folder Navigation

**Feature**: folders-tab-aware
**Phase**: Plan
**Date**: 2026-03-13
**Status**: In Progress
**Source**: `RoughIdeas.md §7-4`

---

## 1. Overview

Make the folder sidebar context-aware of the active Script Type tab. When the user selects a Script Type tab (e.g. "Python"), the folder sidebar should show only the folders that contain Python scripts, with count badges reflecting the Python-only count. Clicking a folder while on the Python tab shows Python scripts in that folder.

---

## 2. Problem Statement

Currently, the folder sidebar count badges are computed from **all scripts** regardless of which Script Type tab is active. This creates a confusing experience:

| Situation | Current behaviour | Expected behaviour |
|-----------|------------------|--------------------|
| On "Python" tab, folder "DB Maintenance" has 2 Python + 5 T-SQL scripts | Badge shows `7` | Badge shows `2` |
| On "Python" tab, folder "ETL Jobs" has 0 Python scripts | Row still shows, badge shows `3` | Row is hidden (no Python scripts here) |
| On "Python" tab, "All Scripts" row shows `42` (total all types) | ← as is | Shows `12` (Python only) |

The fix is to make all folder-related counts derive from the **tab-filtered** script set, not the full script set.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Folder count badges in the sidebar reflect only the scripts matching the active Script Type tab |
| P0 | "All Scripts" count in the sidebar reflects only the scripts matching the active tab |
| P0 | Folders with zero scripts for the active tab are hidden from the sidebar |
| P0 | Selecting "All" tab restores the original behaviour (all-type counts, all folders visible) |
| P1 | Folder selection + tab selection work correctly together (intersection shown) |
| P1 | Resetting the folder selection (back to "All Scripts") does not reset the active tab |

---

## 4. Non-Goals

- No change to the database schema — purely a client-side filtering change
- No change to how folders are created, renamed, or deleted
- No change to the drag-script-onto-folder assignment flow
- No new UI components needed

---

## 5. Current Filtering Chain

```
initialScripts (all non-deleted scripts from server)
        ↓  selectedFolderId filter
folderFilteredScripts
        ↓  activeTab filter
tabFilteredScripts
        ↓  searchTerm filter
filteredScripts  (what is rendered)
```

The **sidebar badge data** is currently computed from `initialScripts` (step 0 — no filters applied).

---

## 6. Target Filtering Chain

No change to the rendering pipeline. Only the **sidebar badge data source** changes:

```
initialScripts
        ↓  activeTab filter  ← NEW: apply tab first, before folder
tabFilteredAll              ← used for sidebar counts + folder visibility

tabFilteredAll
        ↓  selectedFolderId filter
folderFilteredScripts       ← same as before, feeds tabs + search

(existing tab + search filters follow as before)
```

This produces:

| Data | Old source | New source |
|------|-----------|------------|
| `scriptCountByFolder` (badges) | `initialScripts` | `tabFilteredAll` |
| `totalScriptCount` ("All Scripts" badge) | `initialScripts.length` | `tabFilteredAll.length` |
| Visible folders in sidebar | all folders | folders with `count > 0` in `tabFilteredAll` |

---

## 7. Key Design Decision: Filtering Order

The new derived value `tabFilteredAll` applies the **type tab filter only** (not the folder filter) to `initialScripts`. This is intentional:

- Folder count badges should tell the user *"how many Python scripts are in this folder"*, so they should filter by type but NOT by the currently-selected folder (that would always show the folder's own count as the badge, not the cross-tab count).
- The "All Scripts" badge and visible folder list derive from the same base.

When `activeTab === 'All'`: `tabFilteredAll === initialScripts` — no change from current behaviour.

---

## 8. Affected Components

| Component | Change |
|-----------|--------|
| `components/ScriptList.tsx` | Add `tabFilteredAll` derived value; pass updated counts to `FolderSidebar` |
| `components/FolderSidebar.tsx` | Hide folder rows where count === 0 for the active tab |

No new files. No schema changes. No Supabase queries added.

---

## 9. Behaviour Specification

### 9.1 Sidebar: Folder count badges

- Recompute `scriptCountByFolder` from `tabFilteredAll` instead of `initialScripts`
- A folder row is **hidden** if its count for the current tab is 0
- Exception: if the hidden folder is currently **selected** (`selectedFolderId`), it remains visible with badge `0` (the user is already inside it; hiding it abruptly would be confusing)

### 9.2 Sidebar: "All Scripts" count

- Recompute `totalScriptCount` from `tabFilteredAll.length` instead of `initialScripts.length`
- Shows the number of scripts of the active type across all folders

### 9.3 Tab switching while a folder is selected

When the user switches tabs while a folder is selected:
- If the new tab has scripts in the selected folder → show them (normal behaviour, already works)
- If the new tab has **no** scripts in the selected folder → the script list shows "No results found" (already works), the folder stays selected in the sidebar (keep this — don't auto-deselect)

### 9.4 "All" tab

When `activeTab === 'All'`:
- `tabFilteredAll === initialScripts`
- All folders visible (same as current behaviour)
- Counts are totals across all types (same as current behaviour)

---

## 10. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | On a specific type tab, folder count badges show only scripts of that type | P0 |
| AC-02 | On a specific type tab, folders with no scripts of that type are hidden from the sidebar | P0 |
| AC-03 | On a specific type tab, the "All Scripts" badge shows only scripts of that type | P0 |
| AC-04 | On the "All" tab, folder counts and "All Scripts" count match current behaviour (unchanged) | P0 |
| AC-05 | Clicking a folder while on a type tab shows only scripts of that type in that folder | P1 |
| AC-06 | A selected folder with zero scripts for the current tab remains visible in the sidebar | P1 |
| AC-07 | Switching tabs does not reset the selected folder | P1 |
| AC-08 | All existing CRUD operations (create/rename/delete folder, drag script to folder) are unaffected | P0 |

---

## 11. Future Expansion

| Feature | Notes |
|---------|-------|
| Show empty folders as greyed-out rather than hidden | User preference — hidden is simpler for MVP |
| Tab-aware folder ordering (sort by script count for active tab) | Low priority |
| "Unfiled" virtual row in sidebar | Show scripts with no folder assigned — post-MVP |

---

## 12. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirement, filtering model, acceptance criteria | This document |
| Design | Exact code changes in `ScriptList.tsx` + `FolderSidebar.tsx` | `folders-tab-aware.design.md` |
| Do | Implement changes (pure client-side, no schema change) | Updated `ScriptList.tsx` + `FolderSidebar.tsx` |
| Check | Gap analysis vs design | `folders-tab-aware.analysis.md` |
| Act | Fix any gaps | Updated code |
| Report | Completion report | `folders-tab-aware.report.md` |

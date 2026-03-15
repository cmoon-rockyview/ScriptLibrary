# Plan: Folder Contents View (Child Folders in Right Panel)

**Feature**: folder-contents-view
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-9 and § 7-10

---

## 1. Overview

When the user selects a folder in the sidebar, the right-side content panel currently shows
only script cards — it has no awareness of the folder's direct child folders. This feature
adds **folder cards** to the right panel so the user can see and navigate into sub-folders
directly from the content area, without relying on the sidebar alone.

§ 7-9: Show direct child folders as clickable cards at the top of the content area when a folder is selected.
§ 7-10: Clicking a child folder card drills into that folder, showing its own child folders and scripts.

---

## 2. Problem Statement

The current layout separates folder navigation (left sidebar) from content (right panel), but
the right panel is blind to folder structure. When a parent folder is selected:

- The sidebar shows the folder tree correctly.
- The right panel shows ALL descendant scripts (rolled up from children) with no visual
  indication of which child folder they belong to.
- There is no way to drill into a child folder by clicking in the content area — you must
  use the sidebar.

This creates a confusing experience: the script count badge on a parent folder includes child
scripts, but you cannot see the child-folder structure in the area where you actually read content.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | When a folder is selected, its direct child folders appear as clickable cards at the top of the right panel |
| P0 | Clicking a child folder card in the right panel navigates into that folder (updates `selectedFolderId`) |
| P0 | When drilling into a child folder, the right panel shows that child's own folders and direct scripts |
| P1 | Child folder cards show the folder name and script count (direct + descendants) |
| P1 | Sidebar selection stays in sync — selecting a folder from the content area also highlights it in the sidebar |
| P2 | A breadcrumb or "back" indicator shows which folder is currently selected |

---

## 4. Non-Goals

- No changes to the sidebar layout or sidebar selection logic
- No infinite-depth folder rendering in the right panel (MVP depth limit: 2 levels)
- No drag-and-drop reordering of folder cards in the right panel
- No folder rename/delete from the right panel folder cards (sidebar already handles those)

---

## 5. Key Design Decision: Direct Scripts Only vs. Rolled-Up Scripts

Currently, when a folder is selected, `folderFilteredScripts` includes scripts from ALL
descendant folders (using `getDescendantIds`). With this feature, the UX changes to a
drill-down model:

| Option | Behaviour when parent folder selected |
|--------|--------------------------------------|
| A — Drill-down (chosen) | Show child folder cards + scripts **directly** in the selected folder only |
| B — Aggregated + folders | Show child folder cards + **all descendant** scripts below them |

**Chosen: Option A (Drill-down)**

Reasons:
- Option B creates redundancy: if all child scripts are already visible in the parent,
  there's no incentive to drill into the child folder.
- Drill-down mirrors OS file explorer behaviour (Windows Explorer, Finder) which users
  already know.
- It makes each folder's contents clearly owned — scripts in a child folder are only
  visible when that child is selected.
- The sidebar count badges already show the rolled-up total, so the user can still see
  the aggregate at a glance.

**Impact on existing filter logic:**

`folderFilteredScripts` in `ScriptList.tsx` currently uses `getDescendantIds` to
include descendant scripts. With this change:
- When `selectedFolderId === null` (All Scripts): unchanged — show everything.
- When `selectedFolderId !== null`: show only scripts where `script.folder_id === selectedFolderId`
  (direct scripts only, not descendants).

Child folder scripts become visible only after the user drills into that child folder.

---

## 6. User Flow

```
User selects "Finance" folder in sidebar
        ↓
Right panel shows:
  ┌──────────────────────────────────────────────┐
  │  📁 Budgets       3 scripts  >               │
  │  📁 Invoices      7 scripts  >               │
  ├──────────────────────────────────────────────┤
  │  [script card] quarterly_report.sql          │
  │  [script card] audit_check.py                │
  └──────────────────────────────────────────────┘
        ↓
User clicks "Budgets" folder card
        ↓
selectedFolderId → "Budgets" UUID
Sidebar highlights "Budgets" (already synced via shared state)
Right panel now shows:
  ┌──────────────────────────────────────────────┐
  │  (no child folders — Budgets is a leaf)      │
  ├──────────────────────────────────────────────┤
  │  [script card] annual_budget.sql             │
  │  [script card] capex_forecast.py             │
  │  [script card] variance_report.ps1           │
  └──────────────────────────────────────────────┘
```

---

## 7. MVP Feature Scope

### 7.1 Child Folder Cards

- Rendered at the top of the right panel, above the script list, when a folder with children is selected.
- Each card shows: folder icon, folder name, script count (using existing `scriptCountByFolder`).
- Clicking a card calls `handleSelectFolder(childFolder.id)` — the exact same function the sidebar uses.
- Cards are sorted alphabetically (matching sidebar order).
- When `selectedFolderId === null` (All Scripts view), no folder cards are shown (no parent context).
- When the selected folder has no children, the folder card section is omitted entirely.

### 7.2 Script Filter Change

- `folderFilteredScripts` filters to **direct scripts only**: `script.folder_id === selectedFolderId`.
- "All Scripts" view (`selectedFolderId === null`) is unchanged: shows all scripts.

### 7.3 Empty State Updates

| Situation | Message |
|-----------|---------|
| Folder has child folders but no direct scripts | Show folder cards; show empty state below: "No scripts directly in this folder" |
| Folder has neither child folders nor scripts | Existing empty state: "No scripts in this folder" |

### 7.4 Breadcrumb (P2 — nice to have)

A simple one-line breadcrumb above the folder cards:
```
All Scripts  >  Finance  >  Budgets
```
Each segment is clickable and calls `handleSelectFolder` with the appropriate ID.
This is a P2 item; the feature is complete without it.

---

## 8. New Component: `FolderCard.tsx`

A small presentational component for rendering a single folder in the content area.

| Prop | Type | Description |
|------|------|-------------|
| `folder` | `Folder` | The folder data (id, name) |
| `scriptCount` | `number` | Total scripts in this folder (direct + descendants) |
| `onClick` | `() => void` | Called when the card is clicked |

Appearance: white card with folder icon, bold folder name, muted script count, right chevron.

---

## 9. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/ScriptList.tsx` | Modify | Change `folderFilteredScripts` to direct-only filter; compute `directChildFolders`; render `FolderCard` list above script cards |
| `components/FolderCard.tsx` | New | Presentational folder card for the right panel |

No changes to `FolderSidebar.tsx`, `lib/folderTree.ts`, `types/script.ts`, or any server files.

---

## 10. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | Selecting a folder with children shows child folder cards at the top of the right panel | P0 |
| AC-02 | Clicking a child folder card navigates into that folder (sidebar and right panel both update) | P0 |
| AC-03 | Right panel shows only scripts directly in the selected folder (not descendants) | P0 |
| AC-04 | "All Scripts" view is unchanged — still shows all scripts across all folders | P0 |
| AC-05 | Folder cards show the folder name and script count | P1 |
| AC-06 | If selected folder has no children, no folder card section is rendered | P1 |
| AC-07 | If selected folder has children but no direct scripts, empty-script message is shown below folder cards | P1 |
| AC-08 | Folder cards are sorted alphabetically | P1 |
| AC-09 | Selecting a folder from the content area highlights it in the sidebar | P1 |

---

## 11. Relationship to Other Features

| Feature | Relationship |
|---------|-------------|
| § 7-2 create-folders | Provides virtual folder data model used here |
| § 7-6 nested-folders | Provides child folder data and `buildFolderTree` utility |
| § 7-9 drag-script-to-folder | Already implemented — `ScriptCard` dragging to sidebar folders is unaffected |
| § 7-4 folders-tab-aware | Sidebar folder visibility per tab — this feature's folder cards respect the active tab context |

---

## 12. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Breadcrumb navigation | Full path clickable breadcrumb above content area |
| Folder card drag target | Allow dragging script cards onto folder cards in the right panel |
| Grid view for folder cards | Show folder cards in a 2- or 3-column grid for large folder lists |
| "Unfiled" virtual folder | Scripts with `folder_id = null` could appear under a virtual "Unfiled" section |

---

## 13. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and UX model | This document |
| Design | `FolderCard.tsx` props/layout; exact `ScriptList.tsx` filter change | `folder-contents-view.design.md` |
| Do | Implement `FolderCard`, update `ScriptList` filter and rendering | Updated files |
| Check | Gap analysis | `folder-contents-view.analysis.md` |
| Report | Completion report | `folder-contents-view.report.md` |

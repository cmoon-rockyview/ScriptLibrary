# Plan: Add New Script from Folder

**Feature**: folder-new-script
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft

---

## 1. Overview

Users should be able to add a new script directly when viewing a specific folder. Currently, scripts can only be added from the main "All Scripts" view. This enhancement improves user workflow by allowing context-aware script creation within folder views.

---

## 2. Problem Statement

When a user is working within a specific folder (e.g., "Database Maintenance"), and they want to create a new script for that folder, they must:

1. Navigate to "All Scripts" view
2. Click "Add Script"
3. Create the script
4. Go back to the folder
5. Drag the new script into the folder (or edit the script to assign the folder)

This workflow is inefficient. Users expect to be able to create a new script directly from within a folder and have it automatically assigned to that folder.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Add "New Script" button available in folder views |
| P0 | When creating a script from a folder, automatically assign that folder to the script |
| P0 | After creation, user stays in the folder view with the new script visible |
| P1 | Add "New Script" button to folder sidebar when a folder is selected |
| P2 | Add "New Script" button to folder dropdown/context menu |

---

## 4. Non-Goals (MVP)

- No bulk script creation
- No script templates or presets
- No folder-specific validation rules
- No auto-generation of script content based on folder

---

## 5. Technical Approach

### 5.1 Data Model Changes

No database schema changes required. The `scripts` table already has `folder_id` column. This feature is purely UI/UX enhancement.

### 5.2 Component Changes

The "Add Script" functionality needs to be enhanced to accept an optional `folderId` parameter:

- **Current**: `addScript(scriptData)` - creates script with no folder
- **Enhanced**: `addScript(scriptData, folderId?)` - creates script with folder if provided

### 5.3 UI Placement Options

| Option | Location | Pros | Cons |
|--------|----------|------|------|
| A | "Add Script" button in page header (same as All Scripts) | Consistent UI location | Users must manually assign folder in form |
| B | "Add Script" button in folder sidebar when folder is selected | Context-aware, clear intent | Only visible when folder selected |
| C | Plus icon on folder item in sidebar | Direct access from specific folder | May clutter folder list |
| D | Both A (with auto-folder) + B | Best of both worlds | Slight UI duplication |

**Selected**: Option D - Provide both header button (with auto-assignment) AND sidebar button

---

## 6. Affected Files

| File | Change Type |
|------|-------------|
| `components/ScriptForm.tsx` | Add `folderId` prop, auto-populate folder dropdown |
| `components/FolderSidebar.tsx` | Add "New Script" button per folder when selected |
| `components/ScriptList.tsx` | Pass `currentFolderId` to add script handlers |
| `app/(app)/page.tsx` | Update to handle folder-aware script creation |
| `types/script.ts` | Update `CreateScriptInput` to include optional `folder_id` |

---

## 7. User Flow

### Flow 1: Create Script from Folder Sidebar

1. User clicks on a folder in the sidebar (e.g., "Database Maintenance")
2. Folder becomes active, script list shows only that folder's scripts
3. A "+" icon appears next to the folder name in sidebar
4. User clicks the "+" icon
5. Script form opens with "Folder" dropdown pre-selected to "Database Maintenance"
6. User fills script details (title, content, type, etc.)
7. User clicks "Save"
8. Script is created with `folder_id` set to current folder
9. User remains in folder view, new script appears in list

### Flow 2: Create Script from Header while in Folder View

1. User is viewing a specific folder
2. User clicks main "Add Script" button in page header
3. Script form opens with "Folder" dropdown pre-selected to current folder
4. User can change folder if desired
5. User fills script details and saves
6. Script is created with selected folder_id
7. User remains in folder view

---

## 8. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | "Add Script" button in header pre-populates folder dropdown when viewing a folder | P0 |
| AC-02 | New script created from folder view is automatically assigned to that folder | P0 |
| AC-03 | User remains in folder view after creating script | P0 |
| AC-04 | New script appears in folder list immediately after creation | P0 |
| AC-05 | Folder sidebar shows "+" icon next to active folder | P1 |
| AC-06 | Clicking "+" icon on folder opens script form with folder pre-selected | P1 |
| AC-07 | User can manually change folder in form even when pre-populated | P0 |
| AC-08 | When viewing "All Scripts", no folder is pre-selected in new script form | P0 |

---

## 9. Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Folder is deleted while form is open | Handle gracefully - show error or clear folder selection |
| User switches folder while form is open | Pre-selected folder updates to current folder (or preserve user's selection) |
| Script type tab is also selected (e.g., Python folder) | Both folder and script type filters apply to new script |

---

## 10. Technology Choices

| Concern | Approach |
|---------|----------|
| Folder ID passing | URL query param or state variable in ScriptList |
| Form pre-population | Pass `folderId` as prop to ScriptForm |
| Sidebar "+" button | Conditional rendering based on active folder state |
| State management | React useState in ScriptList component |

---

## 11. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, user flows, acceptance criteria | This document |
| Design | Component prop changes, UI mockup for sidebar "+" button | `folder-new-script.design.md` |
| Do | Implement folder-aware script creation, sidebar button | Working folder script creation |
| Check | Gap analysis vs design | `folder-new-script.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `folder-new-script.report.md` |

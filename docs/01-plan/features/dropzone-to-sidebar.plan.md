---
feature: dropzone-to-sidebar
phase: plan
status: completed
created: 2026-03-14
---

# Plan: Move Drop Zone Hint to Bottom of Left Sidebar

## Problem Statement
The "Drop script files or a folder here to import" hint section currently sits at the **top of the right panel** in `ScriptList.tsx`. This prime content area should be reserved for folder cards, search, and script listings. The drop hint is more logically associated with the folder/import workflow managed in the left sidebar.

## Goal
Move the three-state drop zone hint block (processing indicator / confirmation banner / default static hint) from the top of the right panel to the **bottom of the left sidebar panel** in `ScriptList.tsx`.

## Scope
- **In scope**: Relocate the JSX block (lines 412–450 in `ScriptList.tsx`) from the right panel `div` to the `aside` element below `<FolderSidebar>`. Style it to fit the narrower sidebar width.
- **Out of scope**: Changes to `DropZone.tsx`, `FolderSidebar.tsx`, drag-and-drop logic, or any state management.

## Affected Files
- `components/ScriptList.tsx` — only file that needs modification

## Success Criteria
- Drop zone hint no longer appears at the top of the right panel
- Drop zone hint appears at the bottom of the left sidebar below the folder tree
- All three states (processing / confirmation banner / default hint) render correctly in the new position
- Functional behaviour (file/folder drag-and-drop, import queue opening) is unchanged

# Plan: sidebar-auto-expand

## Feature Summary
When the user selects a folder from the right panel (FolderCard click), the corresponding folder in the left sidebar should automatically expand — making the selection visible in the sidebar tree and revealing any children.

## User Story
As a user, when I click a folder card in the right panel, I expect the left sidebar to auto-expand that folder so I can see its children and confirm my navigation position.

## Requirements
- When `selectedFolderId` changes to a non-null value, expand that folder in the sidebar
- Also expand all ancestor folders so the selected folder is never hidden behind a collapsed parent
- Does not collapse any other folders — only opens what is needed
- Works for both root folders and nested child folders

## Scope
- **In scope**: `useEffect` inside `FolderSidebar` that reacts to `selectedFolderId` prop
- **Out of scope**: Scrolling the sidebar to the selected row, animating the expand

## Affected Files
- `components/FolderSidebar.tsx` — add `useEffect` to auto-expand on selection

## Acceptance Criteria
- [ ] Clicking a FolderCard in the right panel expands that folder in the sidebar
- [ ] All ancestors of the selected folder are also expanded
- [ ] Selecting "All Scripts" (null) does not collapse anything
- [ ] Manual collapse/expand still works normally after auto-expand

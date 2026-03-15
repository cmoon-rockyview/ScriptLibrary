# Plan: scripts-per-page

## Feature Summary
Add a "per page" dropdown control to the right panel that limits how many script cards are displayed at once. The user selects 10, 30, 50, or 100 scripts. Only that many scripts are rendered; the rest are hidden until the user changes the selection.

## User Story
As a user, I want to choose how many scripts are shown in the list so I can keep the panel tidy when a folder contains many scripts.

## Requirements
- Dropdown options: **10, 30, 50, 100**
- Default value: **30**
- Dropdown is visible in the right panel, in the sort control bar area
- Applies **after** all existing filters (folder → tab → search → sort)
- Changing the value immediately re-renders the visible script list
- State persists within the current session (resets on page reload)

## Scope
- **In scope**: Dropdown UI, slice logic applied to `sortedScripts`
- **Out of scope**: Pagination controls (next/previous page), persisting to localStorage

## Affected Files
- `components/ScriptList.tsx` — add `pageSize` state, slice logic, dropdown UI

## Acceptance Criteria
- [ ] Dropdown renders with options 10, 30, 50, 100
- [ ] Default selection is 30
- [ ] Changing the value immediately updates the visible script count
- [ ] Result count label reflects the sliced count vs total
- [ ] Dropdown is styled consistently with the existing sort buttons

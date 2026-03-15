# Plan: sort-scripts

## Feature Summary
Add sort controls to the right panel so users can sort the visible script list by script name (A→Z / Z→A) or by updated date (newest first / oldest first).

## User Story
As a user, I want to sort the script list by name or last-updated date so I can quickly find recently edited scripts or locate scripts alphabetically.

## Requirements
- Sort by **Script Name** (ascending / descending)
- Sort by **Updated Date** (newest first / oldest first)
- Sort controls are visible in the right panel, above the script cards
- Default sort: Updated Date descending (newest first)
- Sort state persists while navigating between folders within the same session
- Sort applies after folder filter, tab filter, and search filter (last step in the pipeline)

## Scope
- **In scope**: Sort UI control (toggle buttons or dropdown), sort logic applied to `filteredScripts`
- **Out of scope**: Persisting sort preference to localStorage/database, sorting folder cards

## Affected Files
- `components/ScriptList.tsx` — add sort state + sort logic + sort UI
- No new files required

## Acceptance Criteria
- [ ] Sort buttons/control visible in right panel
- [ ] Clicking "Name A→Z" sorts scripts alphabetically ascending
- [ ] Clicking "Name Z→A" sorts scripts alphabetically descending
- [ ] Clicking "Newest" sorts by `updated_at` descending
- [ ] Clicking "Oldest" sorts by `updated_at` ascending
- [ ] Active sort is visually highlighted
- [ ] Sort applies on top of existing folder/tab/search filters

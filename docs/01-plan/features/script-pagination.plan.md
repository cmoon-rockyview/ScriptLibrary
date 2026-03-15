# Plan: script-pagination

## Feature Summary
Extend the scripts-per-page dropdown with previous/next page navigation arrows. When the total filtered scripts exceed the selected page size, the user can page through them using arrow buttons below the script list.

## User Story
As a user, when I have more scripts than the selected page size, I want previous/next arrow buttons so I can browse all scripts page by page.

## Requirements
- Show Previous (←) and Next (→) arrow buttons below the script list
- Buttons only appear when `sortedScripts.length > pageSize`
- Previous button disabled on page 1; Next button disabled on last page
- Current page indicator: e.g. "Page 2 of 5"
- Page resets to 1 when: page size changes, folder changes, tab changes, search term changes, sort changes
- Works alongside the existing "Show [N]" dropdown

## Scope
- **In scope**: `currentPage` state, prev/next buttons, page indicator, auto-reset logic
- **Out of scope**: Jump-to-page input, URL-based pagination, per-folder memory

## Affected Files
- `components/ScriptList.tsx` — add `currentPage` state, update slice logic, add pagination UI

## Acceptance Criteria
- [ ] Prev/Next buttons render below the script list when total > pageSize
- [ ] Correct page of scripts shown (`slice(page * pageSize, (page+1) * pageSize)`)
- [ ] Prev disabled on page 0; Next disabled on last page
- [ ] "Page N of M" indicator between the buttons
- [ ] Page resets to 0 on any filter/sort/pageSize change

# Plan: persist-sidebar-width

## Feature Summary
Persist the left/right panel divider position across page loads using `localStorage`. When the user drags the divider, the new width is saved. On next load the saved value is restored instead of defaulting to 30%.

## User Story
As a user, when I resize the sidebar to my preferred width and then reload the page, I want the panel boundary to remain where I left it.

## Requirements
- Read saved sidebar width from `localStorage` on initial render
- Write to `localStorage` whenever the user finishes dragging (on `mouseup`)
- Key: `sidebarWidth`
- Value: number (percentage, 15–60)
- Falls back to default of 30 if no value is stored or the stored value is invalid

## Scope
- **In scope**: `localStorage` read on init, write on drag end
- **Out of scope**: syncing across tabs, server-side persistence

## Affected Files
- `components/ScriptList.tsx` — update `useState` initializer and `onMouseUp` handler

## Acceptance Criteria
- [ ] Dragging divider and reloading keeps the same width
- [ ] First load (no saved value) defaults to 30%
- [ ] Corrupted/out-of-range value falls back to 30%

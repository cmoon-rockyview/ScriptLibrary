---
feature: global-search-above-folders
phase: plan
status: completed
created: 2026-03-14
---

# Plan: Global Search Bar Above Folders

## Problem Statement
The search bar is currently inside the right panel, below the folder cards. This means:
1. It's visually buried below folder navigation
2. It only searches scripts in the currently selected folder (folder-scoped search)

## Goals
1. **Position**: Move the search bar above the folder cards (above the two-column layout) so it is always visible and clearly a global control.
2. **Behaviour**: When a search term is active, search across ALL scripts regardless of the selected folder. When the search is cleared, revert to normal folder-scoped browsing.

## Affected Files
- `components/ScriptList.tsx` — only file that needs modification

## Success Criteria
- SearchBar renders above the two-column (sidebar + content) layout
- Searching with a term active returns results from all folders, not just the selected one
- Clearing the search restores normal folder-filtered browsing
- Type tabs and counts update correctly to reflect the global search result set

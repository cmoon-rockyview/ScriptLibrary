---
feature: current-folder-breadcrumb
phase: plan
status: completed
---

# Plan: Show Current Folder on Right Panel

## Problem
When a folder is selected, the right panel shows scripts and sub-folders but gives no
visual indication of *which* folder the user is currently viewing.

## Goal
Display a breadcrumb path at the top of the right panel showing the full path from
root to the currently selected folder (e.g. "All Scripts" or "Root > Sub-folder").

## Acceptance Criteria
- When no folder selected: show "All Scripts"
- When a folder selected: show full path, e.g. "Database > Maintenance"
- Each ancestor in the path is clickable (navigates to that folder)
- Current (last) segment is not clickable — just styled as active
- Minimal height — does not push content down significantly

---
feature: folder-grid-layout
phase: plan
status: completed
---

# Plan: Folder Grid Layout

## Problem
Folder cards in the right panel are stacked in a single column (`flex flex-col`), wasting horizontal space when multiple folders are present.

## Goal
Display up to 3 folder cards per row using a responsive CSS grid, making better use of available width.

## Acceptance Criteria
- 1 column on narrow screens (< sm)
- 2 columns on medium screens (sm–lg)
- 3 columns on large screens (lg+)
- FolderCard component remains unchanged; only the container layout changes
- Behaviour (click, hover, collapse) unchanged

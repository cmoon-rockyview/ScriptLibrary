---
feature: narrow-header-panel-gap
phase: plan
status: completed
---

# Plan: Narrow Gap Between Header and Panels

## Problem
The `<main>` wrapper uses `py-3` (12px top + 12px bottom) — the 12px gap between
the sticky navbar and the panels still feels too large.

## Goal
Reduce only the top padding to 4px (`pt-1`) so the panels sit tighter under the header.
Keep bottom padding at 12px (`pb-3`) for comfortable page end spacing.

## Acceptance Criteria
- Gap from navbar to panels: 12px → 4px
- Bottom of page spacing unchanged

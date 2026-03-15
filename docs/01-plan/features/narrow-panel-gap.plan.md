---
feature: narrow-panel-gap
phase: plan
status: completed
---

# Plan: Narrow Gap Between Left and Right Panel

## Problem
The drag-handle divider between the left sidebar and right content panel uses `w-2 mx-2`,
creating a 24px visual gap (8px handle + 8px left margin + 8px right margin).

## Goal
Reduce the inter-panel gap by shrinking the drag handle area to `w-1 mx-1` (8px total).

## Acceptance Criteria
- Drag-to-resize still works correctly
- Panels visually sit closer together
- Handle remains visible and hoverable

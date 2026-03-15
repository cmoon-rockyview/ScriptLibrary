---
feature: narrow-panel-inner-padding
phase: plan
status: completed
---

# Plan: Narrow Space Between Left and Right Panel (Inner Padding)

## Problem
The drag handle was already reduced to `w-1 mx-1` (12px total). The remaining visible gap
between the two panels comes from their inner padding: `p-3` (12px) on each panel face.
Total perceived gap: 12px (left panel right edge) + 12px (handle) + 12px (right panel left edge) = 36px.

## Goal
Reduce both panel paddings from `p-3` to `p-2` to tighten the inter-panel gap.

## Acceptance Criteria
- Left sidebar: `p-3` → `p-2`
- Right content panel: `p-3` → `p-2`
- Total gap reduced from 36px to 28px

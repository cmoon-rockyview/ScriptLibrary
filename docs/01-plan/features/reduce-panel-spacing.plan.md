---
feature: reduce-panel-spacing
phase: plan
status: completed
---

# Plan: Reduce Panel Spacing

## Problem
The gap between the header (navbar), left panel (sidebar), and right panel is too large,
wasting vertical and horizontal screen real estate.

## Goal
Tighten the spacing so the three UI regions feel closer together and more compact.

## Key Spacing Sources
| Location | Class | Current | Issue |
|---|---|---|---|
| `NavBar.tsx:40` | `py-4` | 16px top+bottom | Navbar is taller than needed |
| `layout.tsx:30` | `py-8` | 32px top+bottom | Large gap between navbar and panels |
| `ScriptList.tsx:478,535` | `p-3` | 12px all sides | Minor, keep as-is |

## Acceptance Criteria
- Navbar inner vertical padding reduced: `py-4` → `py-2`
- Main content top/bottom padding reduced: `py-8` → `py-3`
- No layout breakage; panels still fill the space correctly

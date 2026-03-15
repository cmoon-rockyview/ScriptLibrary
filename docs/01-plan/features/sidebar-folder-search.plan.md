# Plan: Sidebar Folder Search

**Feature**: sidebar-folder-search
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-11

---

## 1. Overview

Add a search/filter input at the top of `FolderSidebar` so the user can type to instantly narrow the folder list. Matching folders (and their ancestors) stay visible; non-matching folders are hidden.

---

## 2. Problem Statement

As the folder list grows, finding a specific folder by scrolling the sidebar becomes slow. There is currently no way to filter folders by name. A simple text input that filters in real-time solves this directly.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | A text input appears at the top of the sidebar for filtering folders by name |
| P0 | Typing filters the folder list in real-time (case-insensitive partial match) |
| P0 | A matching folder's ancestors are always shown (tree context preserved) |
| P0 | Clearing the input restores the full folder list |
| P1 | Non-matching folders are hidden (not just dimmed) |
| P1 | When a search is active, all matching ancestors are auto-expanded |
| P2 | Show "No folders found" when no folder matches the query |

---

## 4. Non-Goals

- No search across script content or tags (only folder names)
- No fuzzy matching — simple `includes()` substring match is sufficient
- No search history or saved filters
- No highlighting of the matched substring inside the folder name

---

## 5. Key Design Decision: Which Nodes to Show During Search

When the user types a search term, we need to decide which folder nodes to display.

| Option | Approach |
|--------|----------|
| A — Match only | Show only folders whose name matches; no ancestors shown |
| B — Match + ancestors (chosen) | Show matching folders AND all their ancestor folders |

**Chosen: Option B**

Reasons:
- A child folder shown without its parent loses all context — the user cannot tell where it lives in the hierarchy.
- Showing ancestors (even if they don't match) lets the user see and click into the matching child in its proper tree position.
- Ancestors are shown as non-interactive labels (or with reduced opacity) if they don't match themselves.

**Algorithm:**
1. Find all folders whose `name` contains the search term (case-insensitive).
2. For each matching folder, collect its ancestor IDs by walking `parent_id` up the chain.
3. The visible set = matching folders ∪ ancestor folders.
4. Render `flatNodes` but skip any node not in the visible set.

---

## 6. User Flow

```
Sidebar loads normally — full folder tree visible
        ↓
User types "fin" in the search input
        ↓
Folder list filters instantly:
  Finance             ← direct match
    Budgets           ← child of Finance (ancestor of a match? no — but Finance matched)
  HR / Finance Notes  ← direct match
        ↓
User clears the input (× button or backspace to empty)
        ↓
Full folder tree restored
```

---

## 7. MVP Feature Scope

### 7.1 Search Input

- Placed at the top of `FolderSidebar`, above the "All Scripts" row.
- Placeholder text: `Search folders…`
- Has a clear (×) button when non-empty, so the user can reset with one click.
- Controlled by a `folderSearch` state string (empty = no filter active).

### 7.2 Filtering Logic

```
term = folderSearch.trim().toLowerCase()

if term is empty:
  show all flatNodes (current behaviour)
else:
  matchingIds  = folders where name.toLowerCase().includes(term)
  ancestorIds  = for each matchingId, walk parent_id chain until null
  visibleIds   = matchingIds ∪ ancestorIds
  show only flatNodes where node.id ∈ visibleIds
```

### 7.3 Collapse Interaction

When a search is active:
- All matching ancestors are treated as **expanded** (their children are visible) regardless of `collapsedFolderIds`.
- This ensures matching child folders are never hidden behind a collapsed parent.
- The `collapsedFolderIds` state is not mutated during search — it is restored automatically when the search is cleared.

### 7.4 "No Results" State

When `term` is non-empty and `visibleIds` is empty, show:
```
No folders match "fin"
```
in place of the folder tree.

### 7.5 "All Scripts" Row

The "All Scripts" row is always visible regardless of the search term — it is not a folder and should not be filtered.

---

## 8. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FolderSidebar.tsx` | Modify | Add `folderSearch` state, search input UI, and filtering logic |

No other files change. The search is purely local state inside `FolderSidebar` — no props added, no Supabase queries, no parent component changes.

---

## 9. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | Search input is visible at the top of the sidebar | P0 |
| AC-02 | Typing filters the folder list in real-time (partial, case-insensitive) | P0 |
| AC-03 | Matching folders and their ancestors remain visible | P0 |
| AC-04 | Non-matching folders are hidden | P1 |
| AC-05 | Clearing the input (via × button or backspace) restores the full list | P0 |
| AC-06 | Matching child folders are visible even if their parent was collapsed | P1 |
| AC-07 | "All Scripts" row is always visible regardless of search term | P0 |
| AC-08 | "No folders found" message shown when no folders match | P2 |
| AC-09 | Existing folder CRUD (create, rename, delete, drag) is unaffected | P0 |

---

## 10. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and filtering algorithm | This document |
| Design | Exact state, filtering logic, and UI changes in `FolderSidebar.tsx` | `sidebar-folder-search.design.md` |
| Do | Implement search input and filtering | Updated `FolderSidebar.tsx` |
| Check | Gap analysis | `sidebar-folder-search.analysis.md` |
| Report | Completion report | `sidebar-folder-search.report.md` |

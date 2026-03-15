# Design: Sidebar Folder Search

**Feature**: sidebar-folder-search
**Phase**: Design
**Date**: 2026-03-14
**Status**: Draft
**Source**: Plan `docs/01-plan/features/sidebar-folder-search.plan.md`

---

## 1. Affected File

**One file only**: `components/FolderSidebar.tsx`

No new components, no prop changes, no lib changes, no Supabase queries.

---

## 2. New State Variable

Add one state variable after the existing `collapsedFolderIds` declaration:

```typescript
// ── Folder search state ──────────────────────────────────────────────────────
// Empty string = no filter active (full tree shown).
// Non-empty   = real-time filter applied to folder names.
const [folderSearch, setFolderSearch] = useState('');
```

---

## 3. New Computed Value: `visibleFolderIds`

Add this `useMemo` immediately after the `flatNodes` memo:

```typescript
// ── Folder search filter (feature 7-11) ──────────────────────────────────────
// Returns:
//   null          — search is empty; show all folders (no filter)
//   Set (empty)   — search term has no matches
//   Set (filled)  — IDs of matching folders + their ancestors
//
// Ancestors are included so child matches appear within their tree context.
const visibleFolderIds = useMemo(() => {
  const term = folderSearch.trim().toLowerCase();
  if (!term) return null; // null = no filter active

  // Step 1: find all folders whose name contains the search term
  const matchingIds = new Set(
    folders
      .filter((f) => f.name.toLowerCase().includes(term))
      .map((f) => f.id),
  );

  if (matchingIds.size === 0) return new Set<string>(); // empty = no results

  // Step 2: for each match, walk parent_id chain and add all ancestors
  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const visibleIds = new Set(matchingIds);

  for (const id of matchingIds) {
    let current = folderMap.get(id);
    while (current?.parent_id) {
      visibleIds.add(current.parent_id);
      current = folderMap.get(current.parent_id);
    }
  }

  return visibleIds;
}, [folderSearch, folders]);
```

---

## 4. JSX Changes

### 4.1 Search input — add at the top of the returned JSX

**Location**: Inside the outer `<div className="flex flex-col gap-0.5">`, as the
very first child — above the "Folders" section heading.

```tsx
{/* ── Folder search input (feature 7-11) ─────────────────────────
    Filters the folder tree in real-time.  The × button clears the
    search.  Hidden when the folder list is empty.               */}
{folders.length > 0 && (
  <div className="relative mb-1">
    <input
      type="text"
      value={folderSearch}
      onChange={(e) => setFolderSearch(e.target.value)}
      placeholder="Search folders…"
      className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 pr-6 focus:outline-none focus:border-indigo-400 bg-slate-50 placeholder-slate-400"
    />
    {/* Clear button — only visible when input is non-empty */}
    {folderSearch && (
      <button
        type="button"
        onClick={() => setFolderSearch('')}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-base leading-none"
        title="Clear search"
      >
        ×
      </button>
    )}
  </div>
)}
```

### 4.2 "No results" message — add below the divider, before the folder tree

**Location**: Immediately before the `{flatNodes.map(...)}` block.

```tsx
{/* No-results state — shown when search is active but nothing matches */}
{visibleFolderIds !== null && visibleFolderIds.size === 0 && (
  <p className="text-xs text-slate-400 px-2 py-1 italic">
    No folders match &ldquo;{folderSearch.trim()}&rdquo;
  </p>
)}
```

### 4.3 Update the `flatNodes.map` render loop

Two changes inside the existing loop:

**Change A** — hide nodes not in the visible set (when search is active):

Add as the **first guard** inside the `.map` callback, before the existing
collapsed-parent guard:

```tsx
// When search is active, hide folders that don't match (and aren't ancestors)
if (visibleFolderIds !== null && !visibleFolderIds.has(node.id)) {
  return null;
}
```

**Change B** — skip the collapsed-parent check when search is active:

The existing guard is:
```tsx
if (node.depth > 0 && node.parent_id && collapsedFolderIds.has(node.parent_id)) {
  return null;
}
```

Replace with:
```tsx
// During search, ignore collapsed state so matching children are always visible.
// Outside of search, hide children of collapsed parents as normal.
if (
  !folderSearch.trim() &&
  node.depth > 0 &&
  node.parent_id &&
  collapsedFolderIds.has(node.parent_id)
) {
  return null;
}
```

---

## 5. Full Render Loop Guard Order (after changes)

```tsx
{flatNodes.map((node) => {

  // Guard 1 (NEW): hide during active search if not in visible set
  if (visibleFolderIds !== null && !visibleFolderIds.has(node.id)) {
    return null;
  }

  // Guard 2 (MODIFIED): skip collapsed children, but not during search
  if (
    !folderSearch.trim() &&
    node.depth > 0 &&
    node.parent_id &&
    collapsedFolderIds.has(node.parent_id)
  ) {
    return null;
  }

  // ... rest of existing row render (unchanged)
```

---

## 6. Behaviour Matrix

| `folderSearch` | `visibleFolderIds` | Tree shown |
|---|---|---|
| `""` (empty) | `null` | All folders (existing behaviour) |
| `"fin"` — has matches | `Set { "Finance-id", ... }` | Matching folders + ancestors |
| `"xyz"` — no matches | `Set {}` (empty) | "No folders match…" message; tree empty |

---

## 7. State Interaction: Search + Collapse

`collapsedFolderIds` is **not mutated** during search. Instead Guard 2 is bypassed
while `folderSearch` is non-empty. When the user clears the search, the original
collapse state is restored automatically — folders the user had manually collapsed
will re-collapse without any extra logic.

---

## 8. Acceptance Criteria Traceability

| AC | Covered by |
|----|-----------|
| AC-01 Search input visible at top | §4.1 input rendered when `folders.length > 0` |
| AC-02 Real-time partial/case-insensitive filter | §3 `visibleFolderIds` useMemo |
| AC-03 Matches + ancestors visible | §3 Step 2 ancestor walk |
| AC-04 Non-matching folders hidden | §4.3 Guard 1 |
| AC-05 Clear via × or backspace | §4.1 × button + controlled input |
| AC-06 Collapsed parents expanded during search | §4.3 Guard 2 bypass |
| AC-07 "All Scripts" always visible | "All Scripts" row is outside `flatNodes.map` — unaffected |
| AC-08 "No folders found" message | §4.2 no-results paragraph |
| AC-09 Existing CRUD unaffected | All other state and handlers are unchanged |

---

## 9. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements | `sidebar-folder-search.plan.md` ✅ |
| Design | Exact state + logic + JSX changes | This document ✅ |
| Do | Implement in `FolderSidebar.tsx` | Updated component |
| Check | Gap analysis | `sidebar-folder-search.analysis.md` |
| Report | Completion report | `sidebar-folder-search.report.md` |

---
feature: global-search-above-folders
phase: design
status: completed
created: 2026-03-14
---

# Design: Global Search Bar Above Folders

## Logic Change — `searchBase`

Introduce a single derived value `searchBase` that acts as the script pool for tabs, counts, and filtered results:

```
searchTerm active  →  searchBase = initialScripts   (all scripts, cross-folder)
searchTerm empty   →  searchBase = folderFilteredScripts  (normal folder browsing)
```

Replace `folderFilteredScripts` with `searchBase` in:
- `tabs` useMemo
- `countByType` useMemo
- `filteredScripts` useMemo

`folderFilteredScripts`, `tabFilteredAll`, `scriptCountByFolder`, and `visibleFolderCards`
are unchanged (they drive the sidebar and folder cards, not the search results).

## Layout Change — SearchBar position

**Before:**
```
[two-column layout]
  LEFT: FolderSidebar + drop zone
  RIGHT:
    [folder cards]
    [SearchBar]          ← here
    [tabs]
    [script cards]
```

**After:**
```
[SearchBar]              ← moved here, full-width above both columns
[two-column layout]
  LEFT: FolderSidebar + drop zone
  RIGHT:
    [folder cards]
    [tabs]
    [script cards]
```

## Implementation — `components/ScriptList.tsx`

1. **Add `searchBase`** after `scriptCountByFolder`:
```tsx
const searchBase = useMemo(
  () => (searchTerm.trim() ? initialScripts : folderFilteredScripts),
  [searchTerm, initialScripts, folderFilteredScripts],
);
```

2. **Update `tabs`** — change dependency from `folderFilteredScripts` to `searchBase`

3. **Update `countByType`** — change dependency from `folderFilteredScripts` to `searchBase`

4. **Update `filteredScripts`** — change base from `folderFilteredScripts` to `searchBase`

5. **Move `<SearchBar>`** from inside the right panel `<div>` to just above `<div ref={containerRef}>`:
```tsx
<div className="mb-4">
  <SearchBar onSearch={handleSearch} />
</div>
<div ref={containerRef} className="flex">
  ...
</div>
```

6. **Remove** the now-empty `{/* Search bar */}` block from the right panel.

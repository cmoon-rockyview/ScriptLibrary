# Design: script-pagination

## Overview
Replace the simple `slice(0, pageSize)` with a `currentPage`-aware slice. Add Previous/Next buttons and a page indicator rendered below the script card list.

## Component: ScriptList.tsx

### New state
```ts
const [currentPage, setCurrentPage] = useState(0);
```

### Updated slice (replaces displayedScripts)
```ts
const totalPages = Math.ceil(sortedScripts.length / pageSize);
const displayedScripts = sortedScripts.slice(
  currentPage * pageSize,
  (currentPage + 1) * pageSize,
);
```

### Auto-reset: page → 0 on any filter/sort/size change
Use `useEffect` watching the dependencies that invalidate the current page:
```ts
useEffect(() => {
  setCurrentPage(0);
}, [pageSize, sortKey, sortDir, searchTerm, activeTab, selectedFolderId]);
```

### Pagination UI
Rendered **below** the script cards, **above** the result count label.
Only shown when `totalPages > 1`.

```tsx
{totalPages > 1 && (
  <div className="flex items-center justify-center gap-3 mt-4">
    <button
      onClick={() => setCurrentPage((p) => p - 1)}
      disabled={currentPage === 0}
      className="..."
    >
      ← Prev
    </button>
    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
      Page {currentPage + 1} of {totalPages}
    </span>
    <button
      onClick={() => setCurrentPage((p) => p + 1)}
      disabled={currentPage >= totalPages - 1}
      className="..."
    >
      Next →
    </button>
  </div>
)}
```

### Button styles
- Active: `px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-accent-400 hover:text-accent-600 transition-all`
- Disabled: `opacity-40 cursor-not-allowed`

### Updated result count label
```tsx
{sortedScripts.length > pageSize
  ? `Showing ${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, sortedScripts.length)} of ${sortedScripts.length} scripts`
  : `${sortedScripts.length} script${sortedScripts.length !== 1 ? 's' : ''}`}
```

## Data Flow
```
sortedScripts
  → totalPages = ceil(length / pageSize)
  → displayedScripts = slice(page * pageSize, (page+1) * pageSize)
  → render ScriptCards
  → render Prev/Next (when totalPages > 1)
```

## Acceptance Criteria
- [ ] `currentPage` state added, defaults to 0
- [ ] `totalPages` derived from `sortedScripts.length` and `pageSize`
- [ ] `displayedScripts` sliced by page
- [ ] `useEffect` resets page to 0 on filter/sort/size changes
- [ ] Pagination bar renders only when `totalPages > 1`
- [ ] Prev disabled on page 0; Next disabled on last page
- [ ] Result label shows range (e.g. "Showing 31–60 of 85 scripts")

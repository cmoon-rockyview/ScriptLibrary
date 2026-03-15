# Design: scripts-per-page

## Overview
A compact `<select>` dropdown placed in the sort control bar of `ScriptList.tsx`. It controls a `pageSize` state variable that slices `sortedScripts` before rendering.

## Component: ScriptList.tsx

### State additions
```ts
const PAGE_SIZE_OPTIONS = [10, 30, 50, 100] as const;
type PageSize = typeof PAGE_SIZE_OPTIONS[number];
const [pageSize, setPageSize] = useState<PageSize>(30);
```

### Derived value (slice after sort)
```ts
const displayedScripts = sortedScripts.slice(0, pageSize);
```
- Replace `sortedScripts.map(...)` with `displayedScripts.map(...)`

### UI placement
The dropdown sits at the **right end** of the existing sort control bar (between the sort buttons and the right edge). It uses a native `<select>` element styled to match the existing pill buttons.

```
[ Name ↑ ]  [ Updated ↓ ]          Show: [ 30 ▼ ]
```

### Dropdown markup
```tsx
<div className="ml-auto flex items-center gap-1.5">
  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Show</span>
  <select
    value={pageSize}
    onChange={(e) => setPageSize(Number(e.target.value) as PageSize)}
    className="text-xs border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1.5
               bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300
               font-semibold focus:outline-none focus:border-accent-400
               focus:ring-1 focus:ring-accent-500/20 cursor-pointer"
  >
    {PAGE_SIZE_OPTIONS.map((n) => (
      <option key={n} value={n}>{n}</option>
    ))}
  </select>
</div>
```

### Result count label update
Show how many are displayed vs total available:
```tsx
{sortedScripts.length > pageSize
  ? `Showing ${pageSize} of ${sortedScripts.length} scripts`
  : `${sortedScripts.length} script${sortedScripts.length !== 1 ? 's' : ''}`}
```

## Data Flow
```
initialScripts
  → folderFilteredScripts  (folder filter)
  → filteredScripts        (tab + search filter)
  → sortedScripts          (sort)
  → displayedScripts       (slice 0..pageSize)  ← NEW
  → render ScriptCards
```

## Acceptance Criteria
- [ ] `PAGE_SIZE_OPTIONS` constant defined outside component
- [ ] `pageSize` state defaults to 30
- [ ] `displayedScripts` is `sortedScripts.slice(0, pageSize)`
- [ ] Dropdown renders with 10 / 30 / 50 / 100 options
- [ ] Changing dropdown value updates displayed cards immediately
- [ ] Result label shows "Showing N of M" when M > N
- [ ] Dropdown styled with pill/rounded appearance matching sort buttons

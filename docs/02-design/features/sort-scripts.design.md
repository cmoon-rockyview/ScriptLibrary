# Design: sort-scripts

## State

```tsx
type SortKey = 'name' | 'updated_at';
type SortDir = 'asc' | 'desc';

const [sortKey, setSortKey] = useState<SortKey>('updated_at');
const [sortDir, setSortDir] = useState<SortDir>('desc');
```

## Sort Toggle Logic

Clicking a sort button:
- If it's a **different** key → set new key, reset direction to its default (`name` → `asc`, `updated_at` → `desc`)
- If it's the **same** key → flip direction

```tsx
function handleSort(key: SortKey) {
  if (key === sortKey) {
    setSortDir(d => d === 'asc' ? 'desc' : 'asc');
  } else {
    setSortKey(key);
    setSortDir(key === 'name' ? 'asc' : 'desc');
  }
}
```

## Filtering Pipeline (updated)

```
folderFilteredScripts
  → tabs / countByType (unchanged, uses folderFilteredScripts)
  → filteredScripts (folder + tab + search)
  → sortedScripts   ← NEW: apply sort to filteredScripts
  → render sortedScripts
```

## Sort useMemo

```tsx
const sortedScripts = useMemo(() => {
  return [...filteredScripts].sort((a, b) => {
    if (sortKey === 'name') {
      const cmp = a.title.localeCompare(b.title);
      return sortDir === 'asc' ? cmp : -cmp;
    } else {
      const ta = new Date(a.updated_at).getTime();
      const tb = new Date(b.updated_at).getTime();
      return sortDir === 'asc' ? ta - tb : tb - ta;
    }
  });
}, [filteredScripts, sortKey, sortDir]);
```

## UI — Sort Control Bar

Positioned between the type tabs and the script cards.
Two pill-style toggle buttons. Active button is highlighted violet.

```
[ Name ↑↓ ]  [ Updated ↑↓ ]     {N scripts}
```

Layout: `flex items-center gap-2 mb-4`

Each button:
- Shows label + directional arrow (↑ asc, ↓ desc) when active
- Inactive: slate pill
- Active: violet pill with border

## Visual Design

```tsx
<div className="flex items-center gap-2 mb-4">
  {/* Name sort button */}
  <button onClick={() => handleSort('name')} className={sortKey === 'name' ? activeClass : inactiveClass}>
    Name {sortKey === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
  </button>

  {/* Updated sort button */}
  <button onClick={() => handleSort('updated_at')} className={sortKey === 'updated_at' ? activeClass : inactiveClass}>
    Updated {sortKey === 'updated_at' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
  </button>

  {/* Result count — pushed right */}
  <span className="ml-auto text-xs text-slate-500">{sortedScripts.length} script{sortedScripts.length !== 1 ? 's' : ''}</span>
</div>
```

## Placement in ScriptList.tsx right panel

```
SearchBar
Folder cards (if any)
Type tabs
[Sort control bar]   ← NEW
Script cards         (render sortedScripts instead of filteredScripts)
```

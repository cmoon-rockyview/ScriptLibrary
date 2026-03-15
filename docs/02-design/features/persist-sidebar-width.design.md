# Design: persist-sidebar-width

## Overview
Two small changes to `ScriptList.tsx`: lazy-initialize `sidebarWidth` from `localStorage`, and write back on `mouseup`.

## Component: ScriptList.tsx

### State initializer (lazy)
```ts
const SIDEBAR_WIDTH_KEY = 'sidebarWidth';
const DEFAULT_SIDEBAR_WIDTH = 30;

const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
  if (typeof window === 'undefined') return DEFAULT_SIDEBAR_WIDTH;
  const stored = localStorage.getItem(SIDEBAR_WIDTH_KEY);
  if (stored === null) return DEFAULT_SIDEBAR_WIDTH;
  const parsed = Number(stored);
  return Number.isFinite(parsed) && parsed >= 15 && parsed <= 60
    ? parsed
    : DEFAULT_SIDEBAR_WIDTH;
});
```

The lazy initializer runs only once on mount. The `typeof window` guard is for SSR safety (Next.js).

### Write on drag end (onMouseUp)
In the existing `onMouseUp` handler inside the `useEffect`:
```ts
function onMouseUp() {
  if (!isResizing.current) return;
  isResizing.current = false;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
  // Persist the final width after drag ends
  setSidebarWidth((w) => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(w));
    return w;
  });
}
```

Note: We use the functional updater form to read the latest `sidebarWidth` without adding it to the `useEffect` dependency array (avoids re-registering mouse listeners on every drag).

## Acceptance Criteria
- [ ] `SIDEBAR_WIDTH_KEY` constant defined
- [ ] `useState` uses lazy initializer that reads `localStorage`
- [ ] SSR guard (`typeof window === 'undefined'`) present
- [ ] Out-of-range / NaN values fall back to 30
- [ ] `onMouseUp` writes the final value to `localStorage`
- [ ] No new files or dependencies required

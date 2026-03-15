# Design: panel-backgrounds

## Overview
Two class additions in `ScriptList.tsx` — one on the `<aside>` (left), one on the right `<div>`. The global `<main>` background stays untouched.

## Color scheme

| Area | Light mode | Dark mode |
|------|-----------|-----------|
| Left panel | `bg-slate-100/90` | `dark:bg-slate-900/70` |
| Right panel | `bg-white/80` | `dark:bg-slate-800/50` |

Both get `rounded-2xl p-3` so they feel like distinct cards floating on the page background.

## Component: ScriptList.tsx

### Left aside (current)
```tsx
<aside className="flex-shrink-0 pt-1 min-w-0 flex flex-col" style={{ width: `${sidebarWidth}%` }}>
```

### Left aside (updated)
```tsx
<aside
  className="flex-shrink-0 min-w-0 flex flex-col rounded-2xl p-3 bg-slate-100/90 dark:bg-slate-900/70 backdrop-blur-sm"
  style={{ width: `${sidebarWidth}%` }}
>
```

### Right panel (current)
```tsx
<div className="flex-1 min-w-0">
```

### Right panel (updated)
```tsx
<div className="flex-1 min-w-0 rounded-2xl p-3 bg-white/80 dark:bg-slate-800/50 backdrop-blur-sm">
```

## Acceptance Criteria
- [ ] `<aside>` has `bg-slate-100/90 dark:bg-slate-900/70 rounded-2xl p-3 backdrop-blur-sm`
- [ ] Right `<div>` has `bg-white/80 dark:bg-slate-800/50 rounded-2xl p-3 backdrop-blur-sm`
- [ ] `pt-1` removed from aside (replaced by unified `p-3`)
- [ ] No other layout changes

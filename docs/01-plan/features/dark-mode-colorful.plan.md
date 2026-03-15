---
feature: dark-mode-colorful
phase: plan
status: completed
created: 2026-03-14
---

# Plan: Dark/Light Mode + Colorful Design

## Goals
1. **Dark / Light mode toggle** — stored in `localStorage`, applied via `dark` class on `<html>`.
2. **More colorful design** — script-type color coding (left stripe + badge), hash-based tag colors, more vibrant NavBar.

## Affected Files
### New
- `components/ThemeToggle.tsx`

### Modified
- `tailwind.config.ts` — add `darkMode: 'class'`
- `app/layout.tsx` — inline theme-init script + `suppressHydrationWarning`
- `app/globals.css` — `color-scheme: dark` rule
- `app/(app)/layout.tsx` — dark background gradient
- `lib/constants.ts` — add `SCRIPT_TYPE_COLORS` map
- `components/NavBar.tsx` — ThemeToggle + dark variants + more vibrant gradient
- `components/ScriptCard.tsx` — left color stripe + type badge + dark variants
- `components/TagBadge.tsx` — hash-based colorful palette + dark variants
- `components/SearchBar.tsx` — dark variants
- `components/ScriptList.tsx` — dark variants on tabs, drop zone, empty states
- `components/FolderSidebar.tsx` — dark variants throughout

## Success Criteria
- Clicking the toggle switches between dark and light; preference persists after page reload
- No flash of incorrect theme on page load
- Each script type (T-SQL, Python, etc.) has its own distinct accent color
- Tags show varied colors based on tag content (stable per tag name)
- All UI elements are legible in both dark and light modes

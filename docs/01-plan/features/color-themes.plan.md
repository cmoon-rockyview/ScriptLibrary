# Plan: color-themes

## Feature Summary
A theme picker in the NavBar lets users choose from 6 color themes that change the entire app's accent color palette. Theme persists across sessions via localStorage.

## 6 Themes
| ID | Name | Primary |
|---|---|---|
| violet | Violet (default) | #7c3aed |
| ocean | Ocean | #2563eb |
| forest | Forest | #059669 |
| sunset | Sunset | #ea580c |
| rose | Rose | #e11d48 |
| indigo | Indigo | #4f46e5 |

## Architecture
- CSS custom properties (RGB triplets) on `html[data-color-theme]`
- Tailwind `accent` color scale backed by those CSS vars
- All UI chrome uses `accent-*` Tailwind classes instead of hardcoded `violet-*`
- Script-type badge colors (SCRIPT_TYPE_COLORS) stay unchanged — they are data-specific

## Affected Files
- `app/globals.css` — CSS variable definitions per theme
- `tailwind.config.ts` — extend with `accent` color
- `lib/themes.ts` — theme metadata (NEW)
- `components/ThemePicker.tsx` — swatch selector UI (NEW, Client Component)
- `app/layout.tsx` — init script applies colorTheme from localStorage
- `components/NavBar.tsx` + ThemeToggle + FolderSidebar + ScriptList + SearchBar + FolderCard + ScriptCard + ScriptPreviewModal — replace violet/purple accent refs with accent-*

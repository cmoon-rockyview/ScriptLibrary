---
feature: dark-mode-colorful
phase: design
status: completed
created: 2026-03-14
---

# Design: Dark/Light Mode + Colorful Design

## Dark Mode Architecture

### Mechanism
- Tailwind `darkMode: 'class'` — applies dark styles when `<html>` has `class="dark"`
- Inline `<script>` in `app/layout.tsx` runs before React hydration to avoid theme flash
- `localStorage.getItem('theme')` → 'dark'|'light'|null (null = respect `prefers-color-scheme`)
- `ThemeToggle` (Client Component) toggles the `dark` class and saves to localStorage

### ThemeToggle component
- Sun icon (in dark mode) / Moon icon (in light mode)
- Direct DOM toggle: `document.documentElement.classList.toggle('dark')`
- Added to NavBar (Server Component includes it as a Client island)

## Color Scheme: Script Types

| Type        | Stripe     | Badge                                      |
|-------------|------------|--------------------------------------------|
| T-SQL       | blue-500   | blue-50/blue-700/blue-200                  |
| PL/SQL      | indigo-500 | indigo-50/indigo-700/indigo-200            |
| MySQL       | orange-500 | orange-50/orange-700/orange-200            |
| Python      | emerald-500| emerald-50/emerald-700/emerald-200         |
| PowerShell  | sky-500    | sky-50/sky-700/sky-200                     |
| Bash        | amber-500  | amber-50/amber-700/amber-200               |
| Other       | slate-400  | slate-100/slate-600/slate-200              |

Defined as `SCRIPT_TYPE_COLORS` in `lib/constants.ts` with complete Tailwind class strings.

## Color Scheme: Tags

8-color palette, color selected by `tag.charCodeAt(0) % 8`:
violet, blue, emerald, amber, rose, cyan, orange, indigo

Each color set: `bg-X-100 text-X-700 border border-X-200` (light) / `dark:bg-X-900/50 dark:text-X-300 dark:border-X-800` (dark)

## Key Dark Mode Mappings

| Light | Dark |
|-------|------|
| `bg-white` | `dark:bg-slate-800` |
| `bg-slate-50` body | `dark:bg-slate-950` |
| `bg-slate-100` | `dark:bg-slate-700` |
| `border-slate-200` | `dark:border-slate-700` |
| `text-slate-900` | `dark:text-slate-100` |
| `text-slate-700` | `dark:text-slate-300` |
| `text-slate-500` | `dark:text-slate-400` |
| `hover:bg-violet-50` | `dark:hover:bg-violet-900/30` |
| gradient backgrounds | equivalent dark: muted versions |

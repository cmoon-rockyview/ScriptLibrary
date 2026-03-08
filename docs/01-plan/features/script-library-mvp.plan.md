# Plan: Script Library MVP

**Feature**: script-library-mvp
**Phase**: Plan
**Date**: 2026-03-07
**Status**: In Progress

---

## 1. Overview

A personal script library web application to store, search, preview, copy, and manage code scripts. Built with Next.js + TypeScript + Supabase, designed for personal use now with a clear path to multi-user support later.

---

## 2. Problem Statement

As a developer/DBA, maintaining scripts across multiple tools (text editors, notes, folders) makes them hard to find, reuse, and share. A centralized, searchable library with syntax highlighting and one-click copy solves this pain point.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Store scripts with rich metadata (title, type, purpose, tags) |
| P0 | Search scripts by title, type, purpose, note, tags |
| P0 | Syntax-highlighted read-only preview per script type |
| P0 | One-click copy of full script to clipboard |
| P0 | Create, Edit, Delete (soft delete) scripts |
| P1 | Version tracking (increment VersionNo on edit) |
| P2 | Deploy to Vercel |
| P3 | Multi-user / Supabase Auth (post-MVP) |

---

## 4. Non-Goals (MVP)

- No authentication or login screen
- No version history browsing UI (store VersionNo only)
- No real-time collaboration
- No FullScript full-text search (optional stretch goal)
- No mobile-first design (functional on desktop is sufficient)

---

## 5. Technology Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js 14 App Router | TypeScript, SSR/SSG, Vercel-ready |
| Language | TypeScript | Type safety, maintainability |
| Backend/DB | Supabase | Postgres + REST API, Auth-ready for future |
| Syntax Highlighting | `react-syntax-highlighter` or `prism-react-renderer` | Language-aware coloring |
| Styling | Tailwind CSS | Fast, utility-first, beginner-friendly |
| Clipboard | `navigator.clipboard` API | Native browser API, no extra dep |
| Deployment | Vercel | Next.js native platform |

---

## 6. Data Model

### Table: `scripts`

| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` (PK) | Auto-generated |
| `title` | `text` NOT NULL | Required, used in search |
| `script_type` | `text` (enum check) | T-SQL, PL/SQL, Python, PowerShell, Bash, Other |
| `full_script` | `text` | The actual code content |
| `purpose` | `text` | What the script does |
| `note` | `text` | Additional notes |
| `tags` | `text[]` | Array of tags for grouping/filtering |
| `created_by` | `text` | Defaults to `local_user` for MVP |
| `created_at` | `timestamptz` | Auto set on insert |
| `updated_by` | `text` | Defaults to `local_user` for MVP |
| `updated_at` | `timestamptz` | Auto updated on edit |
| `version_no` | `integer` | Starts at 1, increments on edit |
| `is_deleted` | `boolean` | Soft delete flag, default `false` |

### Supported Script Types (enum-controlled)

```
T-SQL | PL/SQL | Python | PowerShell | Bash | Other
```

---

## 7. MVP Feature Scope

### 7.1 Script List Page (`/`)
- Search box (partial match, case-insensitive) across: Title, ScriptType, Purpose, Note, Tags
- Filter dropdown by ScriptType
- Filter by Tags (optional, if easy)
- Paginated/scrollable list of non-deleted scripts
- Quick Copy button on each list item
- "Add New Script" button → navigate to Create page

### 7.2 Script Detail Page (`/scripts/[id]`)
- Display all metadata fields
- Syntax-highlighted read-only script preview (language-aware)
- Copy button (copies full script)
- Edit button → navigate to Edit page
- Delete button → soft delete with confirmation dialog

### 7.3 Create Script Page (`/scripts/new`)
- Form: Title (required), ScriptType (dropdown), FullScript (textarea), Purpose, Note, Tags
- On save: insert to Supabase, set `created_by = 'local_user'`, `version_no = 1`
- Navigate to detail page after save

### 7.4 Edit Script Page (`/scripts/[id]/edit`)
- Pre-filled form with current script data
- On save: update record, increment `version_no`, update `updated_at` and `updated_by`
- Navigate to detail page after save

---

## 8. Search Requirements

| Requirement | Detail |
|-------------|--------|
| Fields searched | Title, ScriptType, Purpose, Note, Tags |
| Match type | Partial match (ILIKE `%term%`) |
| Case sensitivity | Case-insensitive |
| Performance | Client-side filter on loaded page OR Supabase query with debounce |
| Filters | ScriptType dropdown, Tags filter (optional) |
| FullScript search | Optional stretch goal (Supabase full-text search) |

---

## 9. Copy & Preview Requirements

| Requirement | Detail |
|-------------|--------|
| Copy scope | Entire `full_script` content |
| Copy mechanism | `navigator.clipboard.writeText()` |
| Copy feedback | Toast/badge showing "Copied!" for ~2 seconds |
| Preview | Read-only, syntax-highlighted code block |
| Highlight engine | Language selected based on `script_type` field |
| Preview location | Both List page (truncated) and Detail page (full) |

---

## 10. Delete Behavior

- **Strategy**: Soft delete — set `is_deleted = true`
- Default list query: filter `WHERE is_deleted = false`
- Delete action requires confirmation dialog
- No hard delete in MVP UI

---

## 11. Versioning

- `version_no` stored on each script record
- Starts at `1` on create
- Incremented by `1` on each edit
- No version history browsing UI in MVP
- Future: `script_versions` archive table for full history

---

## 12. UI Pages Summary

| Page | Route | Description |
|------|-------|-------------|
| Script List | `/` | Browse, search, filter, quick copy |
| Script Detail | `/scripts/[id]` | View, syntax preview, copy, edit, delete |
| Create Script | `/scripts/new` | Add new script form |
| Edit Script | `/scripts/[id]/edit` | Update script form |

---

## 13. Folder Structure

```
ScriptCollection/
├── app/
│   ├── layout.tsx               # Root layout with nav
│   ├── page.tsx                 # Script List page
│   ├── scripts/
│   │   ├── new/
│   │   │   └── page.tsx         # Create Script page
│   │   └── [id]/
│   │       ├── page.tsx         # Script Detail page
│   │       └── edit/
│   │           └── page.tsx     # Edit Script page
├── components/
│   ├── ScriptCard.tsx           # List item component
│   ├── ScriptForm.tsx           # Shared create/edit form
│   ├── ScriptPreview.tsx        # Syntax-highlighted viewer
│   ├── CopyButton.tsx           # Clipboard copy with feedback
│   ├── SearchBar.tsx            # Search input component
│   └── DeleteConfirmDialog.tsx  # Soft-delete confirmation
├── lib/
│   ├── supabase.ts              # Supabase client setup
│   └── constants.ts             # Script types enum, defaults
├── types/
│   └── script.ts                # TypeScript interface for Script
├── .env.local                   # Supabase credentials (not committed)
├── .env.example                 # Template for env vars
└── supabase/
    └── schema.sql               # SQL to create scripts table
```

---

## 14. Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=<your-supabase-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

Source: `.\supabase info.txt` (exists in project root, not committed to git).

---

## 15. Developer Requirements

- Every code file must include detailed comments
- Comments must be understandable by a junior developer with no Next.js or Supabase experience
- Use clear folder structure and consistent naming
- Avoid advanced patterns (no complex HOCs, no advanced state management libraries in MVP)
- Keep components small and focused

---

## 16. Future Expansion (Post-MVP)

| Feature | Notes |
|---------|-------|
| Supabase Auth | Email/password login, Google OAuth |
| Multi-user support | Each script tied to `user_id` |
| True `created_by` / `updated_by` | Replaced by authenticated user ID |
| Version history UI | Browse past versions of a script |
| Full script search | Supabase full-text search on `full_script` |
| Tags management UI | Dedicated tag browser/filter page |
| Dark mode | Theme toggle |

---

## 17. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | User can add a new script with all fields | P0 |
| AC-02 | User can edit an existing script; version increments | P0 |
| AC-03 | User can soft-delete a script; it disappears from list | P0 |
| AC-04 | User can search scripts by title, type, purpose, note, tags | P0 |
| AC-05 | User can view a script detail with syntax highlighting | P0 |
| AC-06 | User can copy a script to clipboard with one click and sees confirmation | P0 |
| AC-07 | Script types are constrained to predefined values | P0 |
| AC-08 | Supabase credentials are only in env variables, not hardcoded | P0 |
| AC-09 | App runs locally with `npm run dev` | P0 |
| AC-10 | App is structured for Vercel deployment | P1 |

---

## 18. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements, data model, scope | This document |
| Design | UI wireframes, component design, API contract, DB schema SQL | `script-library-mvp.design.md` |
| Do | Implement Supabase schema, Next.js app, components | Working application |
| Check | Gap analysis vs design | `script-library-mvp.analysis.md` |
| Act | Fix gaps, iterate | Updated code |
| Report | Completion report | `script-library-mvp.report.md` |

# Design: Script Library MVP

**Feature**: script-library-mvp
**Phase**: Design
**Date**: 2026-03-07
**Status**: In Progress
**References**: `docs/01-plan/features/script-library-mvp.plan.md`

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Browser (Client)                      │
│                                                          │
│  Next.js App Router (SSR + Client Components)           │
│  ┌──────────┐ ┌───────────┐ ┌──────────┐ ┌──────────┐ │
│  │  List /  │ │Detail /[id]│ │  New     │ │Edit /[id]│ │
│  │  page    │ │  page     │ │  page    │ │/edit page│ │
│  └──────────┘ └───────────┘ └──────────┘ └──────────┘ │
│        │             │             │            │        │
│  ┌─────────────────────────────────────────────────┐   │
│  │              Supabase JS Client (@supabase/ssr)  │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │
                    HTTPS / REST
                          │
┌─────────────────────────────────────────────────────────┐
│                     Supabase                             │
│  ┌──────────────────────┐  ┌─────────────────────────┐ │
│  │  PostgREST (auto API) │  │  PostgreSQL Database     │ │
│  │  - scripts table      │  │  - scripts table         │ │
│  └──────────────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

- **Rendering**: Pages use `async` server components for initial data fetch; interactive parts (search, copy, delete confirm) are `'use client'` components.
- **No custom API routes needed** in MVP — Supabase JS client queries directly from components/server actions.
- **Auth**: RLS (Row Level Security) disabled for MVP; re-enable when Supabase Auth is added later.

---

## 2. Database Schema

### 2.1 SQL — Create Table

```sql
-- supabase/schema.sql
-- ============================================================
-- Script Library MVP - Database Schema
-- Run this SQL in Supabase SQL Editor to set up the database.
-- ============================================================

-- Create the scripts table
CREATE TABLE IF NOT EXISTS scripts (
  -- Primary key: automatically generated unique ID
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Title is required and used heavily in search
  title         TEXT NOT NULL,

  -- ScriptType is restricted to known values via CHECK constraint
  script_type   TEXT NOT NULL CHECK (
    script_type IN ('T-SQL', 'PL/SQL', 'Python', 'PowerShell', 'Bash', 'Other')
  ),

  -- The actual script content
  full_script   TEXT,

  -- What this script does
  purpose       TEXT,

  -- Any extra notes about this script
  note          TEXT,

  -- Tags stored as an array of text values for flexible grouping
  tags          TEXT[] DEFAULT '{}',

  -- Who created/updated the script (placeholder for MVP; will use auth later)
  created_by    TEXT NOT NULL DEFAULT 'local_user',
  updated_by    TEXT NOT NULL DEFAULT 'local_user',

  -- Automatic timestamps
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Version tracking: starts at 1, increments on every edit
  version_no    INTEGER NOT NULL DEFAULT 1,

  -- Soft delete: set to true instead of removing the row
  is_deleted    BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============================================================
-- Index: speeds up search queries on title and script_type
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_scripts_title
  ON scripts (title);

CREATE INDEX IF NOT EXISTS idx_scripts_script_type
  ON scripts (script_type);

CREATE INDEX IF NOT EXISTS idx_scripts_tags
  ON scripts USING GIN (tags);

CREATE INDEX IF NOT EXISTS idx_scripts_is_deleted
  ON scripts (is_deleted);

-- ============================================================
-- Function + Trigger: auto-update updated_at on every edit
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_scripts_updated_at
  BEFORE UPDATE ON scripts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

### 2.2 TypeScript Interface

```typescript
// types/script.ts

/**
 * Represents one script record as returned from Supabase.
 * This matches the column names in the `scripts` table.
 */
export interface Script {
  id: string;
  title: string;
  script_type: ScriptType;
  full_script: string | null;
  purpose: string | null;
  note: string | null;
  tags: string[];
  created_by: string;
  updated_by: string;
  created_at: string;   // ISO 8601 datetime string
  updated_at: string;   // ISO 8601 datetime string
  version_no: number;
  is_deleted: boolean;
}

/**
 * The allowed values for script_type.
 * These match the CHECK constraint in the database.
 */
export type ScriptType = 'T-SQL' | 'PL/SQL' | 'Python' | 'PowerShell' | 'Bash' | 'Other';

/**
 * Used when creating a new script.
 * Omit auto-generated fields (id, created_at, updated_at, version_no, is_deleted).
 */
export type CreateScriptInput = {
  title: string;
  script_type: ScriptType;
  full_script?: string;
  purpose?: string;
  note?: string;
  tags?: string[];
};

/**
 * Used when updating an existing script.
 * Only the editable fields are included.
 */
export type UpdateScriptInput = {
  title: string;
  script_type: ScriptType;
  full_script?: string;
  purpose?: string;
  note?: string;
  tags?: string[];
};
```

---

## 3. Supabase Client Setup

```typescript
// lib/supabase.ts

/**
 * Creates and exports a Supabase client instance.
 *
 * The URL and anon key come from environment variables defined in .env.local.
 * Never hardcode these values — they would be exposed in version control.
 *
 * NEXT_PUBLIC_ prefix means Next.js will include these in the browser bundle.
 * The anon key is safe to expose (Supabase RLS controls access).
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
```

---

## 4. Constants

```typescript
// lib/constants.ts

/**
 * All supported script types.
 * Used in dropdowns, filters, and syntax highlighter language mapping.
 */
export const SCRIPT_TYPES = [
  'T-SQL',
  'PL/SQL',
  'Python',
  'PowerShell',
  'Bash',
  'Other',
] as const;

/**
 * Maps script_type values to Prism/react-syntax-highlighter language identifiers.
 * Used by ScriptPreview component to pick the correct syntax highlighting grammar.
 */
export const SCRIPT_TYPE_TO_LANGUAGE: Record<string, string> = {
  'T-SQL':      'sql',
  'PL/SQL':     'sql',
  'Python':     'python',
  'PowerShell': 'powershell',
  'Bash':       'bash',
  'Other':      'text',
};

/**
 * Default author placeholder used while authentication is not implemented.
 */
export const DEFAULT_USER = 'local_user';
```

---

## 5. Component Architecture

```
app/
├── layout.tsx                   # Root layout: NavBar + main wrapper
├── page.tsx                     # Script List page (server component)
├── scripts/
│   ├── new/
│   │   └── page.tsx             # Create Script page (client component)
│   └── [id]/
│       ├── page.tsx             # Script Detail page (server component)
│       └── edit/
│           └── page.tsx         # Edit Script page (client component)

components/
├── NavBar.tsx                   # Top navigation bar with app title + "Add Script" button
├── ScriptCard.tsx               # Single script row/card on the List page
├── ScriptList.tsx               # Client component: renders list + handles search/filter state
├── SearchBar.tsx                # Controlled search input with debounce
├── ScriptTypeFilter.tsx         # Dropdown to filter by script type
├── ScriptPreview.tsx            # Syntax-highlighted read-only code viewer
├── CopyButton.tsx               # Clipboard copy button with "Copied!" feedback
├── ScriptForm.tsx               # Shared form for Create and Edit pages
├── DeleteConfirmDialog.tsx      # Modal dialog to confirm soft delete
└── TagBadge.tsx                 # Small badge component for displaying a single tag
```

### 5.1 Component Responsibilities

| Component | Type | Responsibility |
|-----------|------|----------------|
| `NavBar` | Client | App title, link to home, "Add Script" button |
| `ScriptList` | Client | Holds search term + filter state; renders filtered `ScriptCard` list |
| `SearchBar` | Client | Debounced text input; calls `onSearch(term)` callback |
| `ScriptTypeFilter` | Client | Dropdown; calls `onFilter(type)` callback |
| `ScriptCard` | Client | Shows title, type, purpose snippet, tags, quick Copy button |
| `ScriptPreview` | Client | `react-syntax-highlighter` wrapper; maps `script_type` to language |
| `CopyButton` | Client | `navigator.clipboard.writeText()`; shows "Copied!" for 2s |
| `ScriptForm` | Client | Controlled form for title, type, script, purpose, note, tags; used by Create and Edit pages |
| `DeleteConfirmDialog` | Client | Alert dialog with Cancel / Delete buttons; calls `onConfirm()` |
| `TagBadge` | Client | Pure display: renders a single tag as a pill/badge |

---

## 6. Page Designs

### 6.1 Script List Page (`/`)

```
┌──────────────────────────────────────────────────────┐
│  Script Library                        [+ Add Script] │  ← NavBar
├──────────────────────────────────────────────────────┤
│  [🔍 Search scripts...          ] [ScriptType ▼]     │  ← SearchBar + Filter
├──────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────┐  │
│  │ Get all active users              [T-SQL] [Copy]│  │  ← ScriptCard
│  │ Returns a list of non-locked user accounts...  │  │
│  │ [auth] [users] [admin]                         │  │  ← TagBadge × n
│  └────────────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────────────┐  │
│  │ Backup database script          [Python] [Copy]│  │
│  │ Creates a full backup of the target database..│  │
│  │ [backup] [dba]                                 │  │
│  └────────────────────────────────────────────────┘  │
│  ...                                                  │
└──────────────────────────────────────────────────────┘
```

**Data flow:**
1. Server component fetches all non-deleted scripts from Supabase on load.
2. `ScriptList` (client) receives scripts as props and manages search/filter state.
3. Filtering happens client-side (no additional network requests for search).
4. Clicking a card navigates to `/scripts/[id]`.

### 6.2 Script Detail Page (`/scripts/[id]`)

```
┌──────────────────────────────────────────────────────┐
│  Script Library                        [+ Add Script] │
├──────────────────────────────────────────────────────┤
│  ← Back to list                                       │
│                                                       │
│  Get all active users                                 │  ← title
│  T-SQL  •  v3  •  Created 2026-03-07  •  local_user  │  ← metadata row
│  [auth] [users] [admin]                               │  ← tags
│                                                       │
│  Purpose: Returns all non-locked user accounts        │
│  Note:    Run on master database only                 │
│                                                       │
│  ┌────────────────────────────────────┐ [Copy Script] │
│  │ SELECT u.name, u.email             │               │
│  │ FROM   sys.server_principals u     │               │
│  │ WHERE  u.is_disabled = 0           │               │
│  └────────────────────────────────────┘               │
│               (syntax-highlighted, read-only)         │
│                                                       │
│                          [Edit Script]  [Delete]      │
└──────────────────────────────────────────────────────┘
```

### 6.3 Create / Edit Script Page

```
┌──────────────────────────────────────────────────────┐
│  Script Library                        [+ Add Script] │
├──────────────────────────────────────────────────────┤
│  Add New Script  (or: Edit Script — v3)               │
│                                                       │
│  Title *                                              │
│  [                                               ]    │
│                                                       │
│  Script Type *                                        │
│  [ T-SQL          ▼ ]                                 │
│                                                       │
│  Script                                               │
│  [                                               ]    │
│  [                 (textarea)                    ]    │
│  [                                               ]    │
│                                                       │
│  Purpose                                              │
│  [                                               ]    │
│                                                       │
│  Note                                                 │
│  [                                               ]    │
│                                                       │
│  Tags  (comma-separated)                              │
│  [auth, users, admin                             ]    │
│                                                       │
│                      [Cancel]  [Save Script]          │
└──────────────────────────────────────────────────────┘
```

---

## 7. Data Access Patterns (Supabase Queries)

All queries are written using the Supabase JS client. These are the exact operations each page performs.

### 7.1 List all active scripts (List page)

```typescript
// Fetch all scripts where is_deleted = false, ordered newest first
const { data, error } = await supabase
  .from('scripts')
  .select('id, title, script_type, purpose, tags, created_at, version_no')
  .eq('is_deleted', false)
  .order('created_at', { ascending: false });
```

### 7.2 Get a single script (Detail page)

```typescript
// Fetch one script by ID
const { data, error } = await supabase
  .from('scripts')
  .select('*')
  .eq('id', id)
  .eq('is_deleted', false)
  .single();
```

### 7.3 Create a script (Create page)

```typescript
// Insert a new script record
const { data, error } = await supabase
  .from('scripts')
  .insert({
    title,
    script_type,
    full_script,
    purpose,
    note,
    tags,                   // string[] from parsed comma-separated input
    created_by: DEFAULT_USER,
    updated_by: DEFAULT_USER,
    version_no: 1,
  })
  .select('id')
  .single();
// Navigate to /scripts/{data.id} after success
```

### 7.4 Update a script (Edit page)

```typescript
// Update fields and increment version_no
const { error } = await supabase
  .from('scripts')
  .update({
    title,
    script_type,
    full_script,
    purpose,
    note,
    tags,
    updated_by: DEFAULT_USER,
    version_no: currentVersionNo + 1,   // read from existing record first
    // updated_at is handled by the database trigger automatically
  })
  .eq('id', id);
```

### 7.5 Soft delete a script (Detail page)

```typescript
// Mark as deleted instead of removing the row
const { error } = await supabase
  .from('scripts')
  .update({ is_deleted: true, updated_by: DEFAULT_USER })
  .eq('id', id);
// Navigate back to / after success
```

### 7.6 Search (client-side filter logic)

Search happens entirely on the client after the initial page load. No additional Supabase query is needed.

```typescript
// Client-side search + filter logic inside ScriptList.tsx
const filtered = scripts.filter((script) => {
  const term = searchTerm.toLowerCase();
  const matchesSearch =
    !term ||
    script.title.toLowerCase().includes(term) ||
    script.script_type.toLowerCase().includes(term) ||
    (script.purpose ?? '').toLowerCase().includes(term) ||
    (script.note ?? '').toLowerCase().includes(term) ||
    script.tags.some((tag) => tag.toLowerCase().includes(term));

  const matchesType =
    !typeFilter || script.script_type === typeFilter;

  return matchesSearch && matchesType;
});
```

---

## 8. Syntax Highlighting Design

**Library**: `react-syntax-highlighter` with `Prism` renderer.

```typescript
// components/ScriptPreview.tsx (design sketch)
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { SCRIPT_TYPE_TO_LANGUAGE } from '@/lib/constants';

// Accepts script_type and full_script as props
// Picks the correct Prism language based on script_type
// Renders a read-only scrollable code block with dark theme
```

**Language mapping** (from `lib/constants.ts`):

| ScriptType | Prism Language |
|------------|---------------|
| T-SQL | `sql` |
| PL/SQL | `sql` |
| Python | `python` |
| PowerShell | `powershell` |
| Bash | `bash` |
| Other | `text` |

---

## 9. Copy Button Design

```typescript
// components/CopyButton.tsx (design sketch)
// 1. onClick: call navigator.clipboard.writeText(script)
// 2. Set local state: copied = true
// 3. Show "Copied!" label for 2000ms using setTimeout
// 4. Reset: copied = false
// Button text: "Copy" → "Copied!" → "Copy"
// No external library needed — uses native browser clipboard API
```

---

## 10. Tag Input Design

Tags are stored as `text[]` in Supabase. In the form UI, the user enters tags as a comma-separated string.

```typescript
// Conversion in ScriptForm.tsx

// From string to array (on save):
const tags = inputValue.split(',').map((t) => t.trim()).filter(Boolean);
// e.g. "auth, users, admin" → ["auth", "users", "admin"]

// From array to string (on form load for edit):
const inputValue = existingTags.join(', ');
// e.g. ["auth", "users", "admin"] → "auth, users, admin"
```

---

## 11. Environment Variables

```env
# .env.local  (never committed to git)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

```env
# .env.example  (committed to git — safe, no real values)
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## 12. Folder Structure (Full)

```
ScriptCollection/
├── app/
│   ├── layout.tsx               # Root layout: wraps all pages with NavBar
│   ├── globals.css              # Tailwind base styles
│   ├── page.tsx                 # Script List page (server component)
│   └── scripts/
│       ├── new/
│       │   └── page.tsx         # Create Script page
│       └── [id]/
│           ├── page.tsx         # Script Detail page
│           └── edit/
│               └── page.tsx     # Edit Script page
│
├── components/
│   ├── NavBar.tsx
│   ├── ScriptCard.tsx
│   ├── ScriptList.tsx
│   ├── SearchBar.tsx
│   ├── ScriptTypeFilter.tsx
│   ├── ScriptPreview.tsx
│   ├── CopyButton.tsx
│   ├── ScriptForm.tsx
│   ├── DeleteConfirmDialog.tsx
│   └── TagBadge.tsx
│
├── lib/
│   ├── supabase.ts              # Supabase client singleton
│   └── constants.ts             # SCRIPT_TYPES, SCRIPT_TYPE_TO_LANGUAGE, DEFAULT_USER
│
├── types/
│   └── script.ts                # Script, ScriptType, CreateScriptInput, UpdateScriptInput
│
├── supabase/
│   └── schema.sql               # SQL to create table, indexes, trigger
│
├── public/                      # Static assets (favicon, etc.)
│
├── .env.local                   # Real credentials (gitignored)
├── .env.example                 # Safe template
├── .gitignore
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## 13. Dependencies

```json
{
  "dependencies": {
    "next": "^14.x",
    "react": "^18.x",
    "react-dom": "^18.x",
    "@supabase/supabase-js": "^2.x",
    "react-syntax-highlighter": "^15.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/react": "^18.x",
    "@types/react-dom": "^18.x",
    "@types/react-syntax-highlighter": "^15.x",
    "tailwindcss": "^3.x",
    "postcss": "^8.x",
    "autoprefixer": "^10.x"
  }
}
```

---

## 14. Implementation Order

Follow this order to avoid missing dependencies between files:

| Step | Task | Files |
|------|------|-------|
| 1 | Supabase setup | Run `schema.sql` in Supabase dashboard |
| 2 | Init Next.js project | `npx create-next-app@latest` with TypeScript + Tailwind |
| 3 | Install extra packages | `@supabase/supabase-js`, `react-syntax-highlighter` |
| 4 | Configure env vars | `.env.local`, `.env.example` |
| 5 | Types | `types/script.ts` |
| 6 | Constants | `lib/constants.ts` |
| 7 | Supabase client | `lib/supabase.ts` |
| 8 | Shared components | `CopyButton`, `TagBadge`, `ScriptPreview`, `NavBar` |
| 9 | List-specific components | `SearchBar`, `ScriptTypeFilter`, `ScriptCard`, `ScriptList` |
| 10 | Form component | `ScriptForm` |
| 11 | Delete dialog | `DeleteConfirmDialog` |
| 12 | Pages | `layout.tsx` → `page.tsx` (list) → `scripts/new` → `scripts/[id]` → `scripts/[id]/edit` |
| 13 | Local test | `npm run dev`, verify all CRUD flows |
| 14 | Vercel prep | Ensure env vars in `.env.example`, no hardcoded secrets |

---

## 15. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Add new script | `ScriptForm` + Create page + Supabase insert |
| AC-02 | Edit script; version increments | `ScriptForm` + Edit page + Supabase update with `version_no + 1` |
| AC-03 | Soft delete; disappears from list | `DeleteConfirmDialog` + Supabase update `is_deleted = true` |
| AC-04 | Search by title, type, purpose, note, tags | `ScriptList` client-side filter + `SearchBar` + `ScriptTypeFilter` |
| AC-05 | View with syntax highlighting | `ScriptPreview` + `react-syntax-highlighter` + language map |
| AC-06 | One-click copy with confirmation | `CopyButton` + `navigator.clipboard` + 2s "Copied!" state |
| AC-07 | Script types constrained | `SCRIPT_TYPES` constant + DB `CHECK` constraint + dropdown |
| AC-08 | No hardcoded credentials | `lib/supabase.ts` reads from `process.env.*` only |
| AC-09 | Runs locally | Standard `npm run dev` setup |
| AC-10 | Vercel-ready | `NEXT_PUBLIC_*` env vars + Next.js App Router structure |

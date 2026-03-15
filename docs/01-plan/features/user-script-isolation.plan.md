# Plan: User Script Isolation (RLS + Admin Role)

**Feature**: user-script-isolation
**Phase**: Plan
**Date**: 2026-03-14
**Status**: In Progress
**References**: `RoughIdeas.md § 7-15`, `RoughIdeas.md § 7-16`, `docs/01-plan/features/authentication.plan.md`

---

## 1. Overview

Enforce per-user script and folder isolation so that each authenticated user sees only their own
data. A designated administrator account (`cloudgisdeveloper@gmail.com`) retains the ability to
view all users' scripts.

This builds directly on the existing Supabase Auth implementation and activates the Row Level
Security (RLS) policies that were deferred as P2 in the authentication plan.

---

## 2. Problem Statement

Currently, every authenticated user can see and modify every script and folder in the database.
Requirements 7-15 and 7-16 demand that:

- **7-15**: Scripts are private to their owner. A user cannot see another user's scripts.
- **7-16**: The account `cloudgisdeveloper@gmail.com` is the sole admin and can view all scripts
  across all users.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Users see only scripts they created (`created_by` matches their user id) |
| P0 | Users see only folders they created |
| P0 | Users can only insert, update, and delete their own records |
| P0 | Admin (`cloudgisdeveloper@gmail.com`) can read all scripts and folders |
| P1 | Admin can edit or delete any user's scripts (full admin power) |
| P1 | `created_by` column on `scripts` and `folders` stores `auth.uid()` (UUID) instead of email |
| P2 | An "Admin View" label or indicator is shown in the NavBar when admin is logged in |

---

## 4. Non-Goals

- No admin UI dashboard for user management
- No other admin accounts beyond `cloudgisdeveloper@gmail.com`
- No sharing of scripts between users (future feature)
- No migration of existing `'local_user'` rows to a real user id (those rows become orphaned and
  can be cleaned up separately)

---

## 5. Technology

| Concern | Choice | Reason |
|---------|--------|--------|
| Access control | Supabase RLS (Row Level Security) | Enforced at the database level — cannot be bypassed by the application code |
| Admin detection | `auth.jwt() ->> 'email'` inside RLS policy | No custom claims or external table needed for a single admin |
| User identity | `auth.uid()` stored in `user_id UUID` column | UUID is the correct type for Supabase auth identifiers; `created_by TEXT` is kept for display |

---

## 6. Approach

### 6.1 Add `user_id` column to `scripts` and `folders`

The current `created_by TEXT` column stores a display string (email or `'local_user'`).
RLS must compare against `auth.uid()` which is a UUID. A separate `user_id UUID` column is
added so that:

- RLS policies use `user_id = auth.uid()` (correct type, indexed)
- `created_by` is kept as a human-readable label (unchanged)

```sql
-- Migration: add user_id to scripts
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts (user_id);

-- Migration: add user_id to folders
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_folders_user_id ON folders (user_id);
```

When a user creates a script or folder, the application sets `user_id = auth.uid()`.

### 6.2 Enable RLS and create policies

```sql
-- === scripts table ===
ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

-- Helper: is the current user the admin?
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT auth.jwt() ->> 'email' = 'cloudgisdeveloper@gmail.com';
$$;

-- Regular users see only their own scripts; admin sees all
CREATE POLICY "Users see own scripts or admin sees all"
  ON scripts FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

-- Users can insert scripts that belong to them
CREATE POLICY "Users insert own scripts"
  ON scripts FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

-- Users update own scripts; admin updates any
CREATE POLICY "Users update own scripts or admin updates all"
  ON scripts FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

-- Users delete own scripts; admin deletes any
CREATE POLICY "Users delete own scripts or admin deletes all"
  ON scripts FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );

-- === folders table ===
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own folders or admin sees all"
  ON folders FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "Users insert own folders"
  ON folders FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

CREATE POLICY "Users update own folders or admin updates all"
  ON folders FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "Users delete own folders or admin deletes all"
  ON folders FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );
```

### 6.3 Application changes — set `user_id` on write

Every place that creates or updates a script or folder must supply `user_id`:

```ts
// Creating a script
const { data: { user } } = await supabase.auth.getUser();
await supabase.from('scripts').insert({
  ...scriptData,
  user_id: user.id,
  created_by: user.email ?? 'unknown',
});

// Creating a folder
await supabase.from('folders').insert({
  name: folderName,
  user_id: user.id,
  created_by: user.email ?? 'unknown',
});
```

No changes are needed for SELECT queries — RLS filters automatically.

### 6.4 Admin indicator in NavBar

When the logged-in user is `cloudgisdeveloper@gmail.com`, the NavBar shows a small "Admin" badge
next to the user email so the admin can tell they are in the elevated view.

---

## 7. Data Flow

```
User logs in
    │
    ▼
Supabase sets auth.uid() = user's UUID
    │
    ▼
App reads/writes scripts
    │
    ▼
RLS policies check:
  ┌──────────────────────────────────┐
  │ user_id = auth.uid()  → allowed  │
  │ is_admin() = true     → allowed  │
  │ otherwise             → denied   │
  └──────────────────────────────────┘
```

---

## 8. Files to Change

### New SQL (run in Supabase SQL Editor)

```
supabase/schema.sql        # Append migration block for user_id columns + RLS policies
```

### Modified Application Files

```
app/(app)/scripts/new/page.tsx          # Add user_id when inserting a script
app/(app)/scripts/[id]/edit/page.tsx    # Add user_id when updating (upsert keeps it)
components/NavBar.tsx                   # Show "Admin" badge for admin account
components/FolderSidebar.tsx            # Set user_id when creating folders
lib/folderTree.ts                       # Set user_id when inserting folders (if used)
lib/folderImport.ts                     # Set user_id when importing folders
```

---

## 9. Acceptance Criteria

| # | Criteria |
|---|----------|
| AC-01 | After logging in as User A, only scripts created by User A appear in the list |
| AC-02 | After logging in as User B, User A's scripts are completely invisible |
| AC-03 | After logging in as `cloudgisdeveloper@gmail.com`, all users' scripts are visible |
| AC-04 | A new script created by User A has `user_id = User A's auth.uid()` in the database |
| AC-05 | User A cannot update or delete a script belonging to User B (RLS blocks it) |
| AC-06 | Admin can edit and delete any user's script |
| AC-07 | Folders follow the same isolation rules as scripts |
| AC-08 | NavBar shows an "Admin" indicator when admin is logged in |
| AC-09 | Existing rows with `user_id = NULL` are not visible to any regular user |
| AC-10 | Application does not crash or throw RLS errors during normal use |

---

## 10. Migration Strategy

1. Run the `ALTER TABLE` SQL to add `user_id` columns (no data loss)
2. Enable RLS on `scripts` and `folders`
3. Create all policies
4. Deploy updated application code that sets `user_id` on every write
5. Existing rows with `user_id = NULL` become invisible to regular users — this is acceptable since
   there is no real production user data yet; existing test rows can be manually updated or deleted

---

## 11. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define RLS requirements and admin role | This document |
| Design | SQL migration script, policy details, component spec for Admin badge | `user-script-isolation.design.md` |
| Do | Run SQL migration; update app code to set `user_id`; update NavBar | Working isolation |
| Check | Gap analysis vs design | `user-script-isolation.analysis.md` |
| Act | Fix any gaps | Updated code/SQL |
| Report | Completion report | `user-script-isolation.report.md` |

# Design: User Script Isolation (RLS + Admin Role)

**Feature**: user-script-isolation
**Phase**: Design
**Date**: 2026-03-14
**Status**: In Progress
**References**: `docs/01-plan/features/user-script-isolation.plan.md`

---

## 1. Overview

This document specifies all database changes, SQL policies, and application code changes required
to enforce per-user script and folder isolation (RoughIdeas §7-15) with a designated admin account
that bypasses isolation (§7-16).

Authentication is already implemented via Supabase Auth (`@supabase/ssr`). This feature activates
the Row Level Security (RLS) layer and wires `user_id` into every write operation.

---

## 2. Current State Analysis

### 2.1 What exists today

| Location | Current behaviour | Problem |
|----------|-------------------|---------|
| `scripts` table | No RLS; no `user_id` column | Any user sees every script |
| `folders` table | No RLS; no `user_id` column | Any user sees every folder |
| `scripts/new/page.tsx` | Calls `supabase.auth.getUser()`, sets `created_by = user.email` | Does **not** set `user_id` |
| `scripts/[id]/edit/page.tsx` | Calls `supabase.auth.getUser()`, sets `updated_by = user.email` | Does **not** set `user_id` |
| `FolderSidebar.tsx` | `handleCreateFolder` inserts `created_by: DEFAULT_USER` | Uses placeholder, no `user_id` |
| `lib/folderImport.ts` | `matchOrCreateFolder` inserts `created_by: DEFAULT_USER` | Uses placeholder, no `user_id` |
| `components/FileImportQueue.tsx` | Script insert uses `created_by: DEFAULT_USER` | Uses placeholder, no `user_id` |
| `components/NavBar.tsx` | Displays `user.email` | No admin indicator |

### 2.2 Key constant

`lib/constants.ts` exports `DEFAULT_USER = 'local_user'`. All folder/script creates that have not
yet been updated to use real auth still use this constant. After this feature, that constant
becomes unused in all write paths (it can be kept for reference or removed).

---

## 3. Database Design

### 3.1 Migration — add `user_id` columns

Add a `user_id UUID` column to both `scripts` and `folders`. This column stores `auth.uid()` (the
UUID of the Supabase Auth user) and is what the RLS policies compare against.

`created_by TEXT` is kept as a human-readable display string (user email).

```sql
-- ============================================================
-- MIGRATION: user-script-isolation
-- Run this block in the Supabase SQL Editor AFTER the previous
-- migrations (initial schema, create-folders, nested-folders).
-- ============================================================

-- Step 1a: Add user_id to scripts
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS user_id UUID
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts (user_id);

-- Step 1b: Add user_id to folders
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS user_id UUID
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_folders_user_id ON folders (user_id);
```

> **Existing rows**: All existing rows will have `user_id = NULL`. After RLS is enabled, these
> rows will be invisible to regular users (NULL ≠ any auth.uid()). The admin can still see them.
> This is acceptable since there is no production user data yet.

### 3.2 Admin helper function

A single `SECURITY DEFINER` function determines whether the current session belongs to the admin
account. Using a function keeps the admin email in one place and makes policy expressions readable.

```sql
-- Step 2: Admin helper function
-- SECURITY DEFINER runs the function with the owner's privileges,
-- not the caller's — required to safely read auth.jwt().
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT (auth.jwt() ->> 'email') = 'cloudgisdeveloper@gmail.com';
$$;
```

### 3.3 RLS policies — `scripts` table

```sql
-- Step 3: Enable RLS on scripts
ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

-- SELECT: owner sees own rows; admin sees all
CREATE POLICY "scripts_select_policy"
  ON scripts FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

-- INSERT: user can only insert rows they own
CREATE POLICY "scripts_insert_policy"
  ON scripts FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

-- UPDATE: owner updates own rows; admin updates any
CREATE POLICY "scripts_update_policy"
  ON scripts FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

-- DELETE: owner deletes own rows; admin deletes any
CREATE POLICY "scripts_delete_policy"
  ON scripts FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );
```

### 3.4 RLS policies — `folders` table

```sql
-- Step 4: Enable RLS on folders
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "folders_select_policy"
  ON folders FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "folders_insert_policy"
  ON folders FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

CREATE POLICY "folders_update_policy"
  ON folders FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "folders_delete_policy"
  ON folders FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );
```

---

## 4. Application Code Changes

Every write operation must supply `user_id: user.id`. SELECT operations require no change —
RLS filters results automatically.

### 4.1 `lib/constants.ts` — add `ADMIN_EMAIL`

Add a single constant for the admin email so it is referenced from one place in the frontend
(for the admin badge in NavBar).

```ts
// Add to lib/constants.ts
export const ADMIN_EMAIL = 'cloudgisdeveloper@gmail.com';
```

`DEFAULT_USER` is not removed (it may still appear in old data / display) but will no longer be
used in any write path after this feature.

---

### 4.2 `app/(app)/scripts/new/page.tsx`

**Change**: Add `user_id: user?.id ?? null` to the insert payload.

The file already calls `supabase.auth.getUser()` and stores `userEmail`. Add `user_id` alongside
`created_by`:

```diff
  const { data: { user } } = await supabase.auth.getUser();
  const userEmail = user?.email ?? 'unknown';

  const { data: newScript, error } = await supabase
    .from('scripts')
    .insert({
      title:       data.title,
      script_type: data.script_type,
      full_script: data.full_script ?? null,
      task:        data.task ?? null,
      purpose:     data.purpose ?? null,
      note:        data.note ?? null,
      tags:        data.tags ?? [],
      folder_id:   data.folder_id ?? null,
+     user_id:     user?.id ?? null,
      created_by:  userEmail,
      updated_by:  userEmail,
      version_no:  1,
    })
```

---

### 4.3 `app/(app)/scripts/[id]/edit/page.tsx`

**Change**: No change to `user_id` on update — `user_id` is set at creation and must not be
changed on edit (it would transfer ownership). The existing `updated_by: userEmail` is sufficient.

No code changes needed in this file for this feature.

---

### 4.4 `components/FolderSidebar.tsx`

**Change**: `handleCreateFolder` currently inserts `created_by: DEFAULT_USER` with no `user_id`.
Update it to fetch the current user and set both fields.

The component is a Client Component with `supabase` already imported, so
`supabase.auth.getUser()` can be called directly inside the function.

```diff
  async function handleCreateFolder() {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setShowNewInput(false);
      setNewFolderParentId(null);
      return;
    }

    setIsCreating(true);
+   const { data: { user } } = await supabase.auth.getUser();
+
    const { data, error } = await supabase
      .from('folders')
      .insert({
        name:       trimmed,
-       created_by: DEFAULT_USER,
+       user_id:    user?.id ?? null,
+       created_by: user?.email ?? 'unknown',
        parent_id:  newFolderParentId ?? null,
      })
```

Remove the `DEFAULT_USER` import from this file once updated.

---

### 4.5 `lib/folderImport.ts`

**Change**: `matchOrCreateFolder` inserts `created_by: DEFAULT_USER` with no `user_id`.
The function is already `async` and has `supabase` in scope — fetch the user before the insert.

```diff
  async function matchOrCreateFolder(name: string): Promise<Folder | null> {
    const trimmedName = name.trim();

    const { data: existing, error: findError } = await supabase
      .from('folders')
      .select('*')
      .eq('name', trimmedName)
      .eq('is_deleted', false)
      .maybeSingle();

    if (findError) return null;
    if (existing) return existing as Folder;

+   const { data: { user } } = await supabase.auth.getUser();
+
    const { data: created, error: createError } = await supabase
      .from('folders')
-     .insert({ name: trimmedName, created_by: DEFAULT_USER })
+     .insert({
+       name:       trimmedName,
+       user_id:    user?.id ?? null,
+       created_by: user?.email ?? 'unknown',
+     })
      .select('*')
      .single();
```

Remove the `DEFAULT_USER` import from this file once updated.

---

### 4.6 `components/FileImportQueue.tsx`

**Change**: The internal `saveScript` function inserts scripts with `created_by: DEFAULT_USER`
and no `user_id`. The component is a Client Component with `supabase` in scope.

There are two approaches:
1. Fetch user once at component mount and store in a `useRef` or `useState`
2. Fetch user inside `saveScript` on every call

**Chosen approach**: Fetch the user once in a `useEffect` at component mount, store in a `userRef`
(`useRef`). This avoids repeating the auth call for every file in a batch import.

```diff
+ import { useRef, useEffect } from 'react';   // add to existing imports

  export default function FileImportQueue(...) {
+   const userRef = useRef<{ id: string; email: string } | null>(null);
+
+   useEffect(() => {
+     supabase.auth.getUser().then(({ data: { user } }) => {
+       if (user) userRef.current = { id: user.id, email: user.email ?? 'unknown' };
+     });
+   }, []);

    // ...inside saveScript:
    const { error } = await supabase.from('scripts').insert({
      title:       data.title,
      script_type: data.script_type,
      full_script: data.full_script ?? null,
      task:        data.task    ?? null,
      purpose:     data.purpose ?? null,
      note:        data.note    ?? null,
      tags:        data.tags,
      folder_id:   preAssignedFolderId ?? data.folder_id ?? null,
-     created_by:  DEFAULT_USER,
-     updated_by:  DEFAULT_USER,
+     user_id:     userRef.current?.id    ?? null,
+     created_by:  userRef.current?.email ?? 'unknown',
+     updated_by:  userRef.current?.email ?? 'unknown',
      version_no:  1,
    });
```

Remove the `DEFAULT_USER` import from this file once updated.

---

### 4.7 `components/NavBar.tsx`

**Change**: After reading `user` from the server-side Supabase client, compare the email against
`ADMIN_EMAIL` and conditionally render a small "Admin" badge next to the user display.

```diff
+ import { ADMIN_EMAIL } from '@/lib/constants';

  export default async function NavBar() {
    const supabase = createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
+   const isAdmin = user?.email === ADMIN_EMAIL;

    // ...in the user email display block:
    {user && (
      <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-100/80 rounded-full">
        <div className="w-7 h-7 bg-gradient-to-br from-violet-500 to-purple-600 rounded-full flex items-center justify-center text-xs font-semibold text-white shadow-md">
          {user.email.charAt(0).toUpperCase()}
        </div>
        <span className="text-sm font-medium text-slate-600">
          {user.email.split('@')[0]}
        </span>
+       {isAdmin && (
+         <span className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
+           Admin
+         </span>
+       )}
      </div>
    )}
```

---

## 5. TypeScript Type Update

The `Folder` and `Script` types must include the new `user_id` field so TypeScript does not
complain about the additional column returned by Supabase queries.

**File**: `types/script.ts`

```diff
  export interface Script {
    id:          string;
+   user_id:     string | null;
    title:       string;
    // ...rest unchanged
  }

  export interface Folder {
    id:          string;
+   user_id:     string | null;
    name:        string;
    // ...rest unchanged
  }
```

---

## 6. `supabase/schema.sql` Update

Append the complete migration block (Steps 1–4 from §3) to the end of `supabase/schema.sql`
so the file remains the authoritative schema reference.

---

## 7. Implementation Order

Run these steps in sequence to avoid breaking the app mid-migration:

```
Step 1  Add user_id columns (ALTER TABLE — no data loss, no RLS yet)
Step 2  Create is_admin() function in Supabase
Step 3  Enable RLS + create all 8 policies
Step 4  Update app code to set user_id on every write (deploy or run locally)
Step 5  Update TypeScript types (Script, Folder)
Step 6  Add ADMIN_EMAIL to constants.ts
Step 7  Update NavBar.tsx (admin badge)
Step 8  Test: login as regular user → see only own scripts
Step 9  Test: login as cloudgisdeveloper@gmail.com → see all scripts
```

> **Important**: Steps 1–3 (SQL) should be run **before** Step 4 (app code). The app will
> continue working during the SQL migration because `user_id = NULL` rows are unaffected until
> RLS is enabled. Once RLS is enabled, new writes without `user_id` will be rejected by the
> INSERT policy — so deploy the updated app code promptly.

---

## 8. Files Changed Summary

| File | Type | Change |
|------|------|--------|
| `supabase/schema.sql` | SQL | Append migration: `user_id` columns + `is_admin()` + 8 RLS policies |
| `lib/constants.ts` | TS | Add `ADMIN_EMAIL` constant |
| `types/script.ts` | TS | Add `user_id: string \| null` to `Script` and `Folder` interfaces |
| `app/(app)/scripts/new/page.tsx` | TSX | Add `user_id: user?.id` to insert payload |
| `components/FolderSidebar.tsx` | TSX | Fetch user in `handleCreateFolder`; set `user_id` and `created_by` |
| `lib/folderImport.ts` | TS | Fetch user in `matchOrCreateFolder`; set `user_id` and `created_by` |
| `components/FileImportQueue.tsx` | TSX | Fetch user once at mount via `useRef`; set `user_id` and `created_by` in `saveScript` |
| `components/NavBar.tsx` | TSX | Add admin badge when `user.email === ADMIN_EMAIL` |

**Files NOT changed**: `scripts/[id]/edit/page.tsx` (update does not modify `user_id`),
`DropZone.tsx` (no DB writes), `lib/folderTree.ts` (no DB writes).

---

## 9. Acceptance Criteria (from Plan)

| # | Criteria | How verified |
|---|----------|-------------|
| AC-01 | User A sees only their own scripts | Log in as User A; check list |
| AC-02 | User B cannot see User A's scripts | Log in as User B; User A's scripts absent |
| AC-03 | Admin sees all users' scripts | Log in as cloudgisdeveloper@gmail.com; all visible |
| AC-04 | New script has correct `user_id` in DB | Check Supabase table editor |
| AC-05 | User A cannot update User B's script | RLS UPDATE policy blocks it |
| AC-06 | Admin can edit/delete any script | Test from admin account |
| AC-07 | Folders follow same isolation rules | Same tests as AC-01 to AC-06 for folders |
| AC-08 | NavBar shows "Admin" badge for admin | Log in as admin; badge visible |
| AC-09 | Existing NULL `user_id` rows invisible to regular users | Verify in list |
| AC-10 | No RLS errors during normal use | Check browser console + Supabase logs |

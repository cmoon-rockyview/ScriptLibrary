# Design: Admin User Management

**Feature**: admin-user-management
**Phase**: Design
**Date**: 2026-03-14
**Status**: In Progress
**References**: `docs/01-plan/features/admin-user-management.plan.md`

---

## 1. Overview

Detailed specification for all new files and modifications needed to give the administrator
(`cloudgisdeveloper@gmail.com`) a user management panel at `/admin/users`.

The panel lets the admin view every registered user and toggle their account status
(enabled ↔ disabled) using Supabase's built-in ban mechanism via the Admin API.

---

## 2. Architecture

```
Browser (admin only)
  │
  ├─ GET /admin/users
  │      │
  │      ├─ middleware.ts            → verifies session exists (redirects to /login if not)
  │      ├─ app/(admin)/layout.tsx   → verifies user is admin (redirects to / if not)
  │      └─ app/(admin)/admin/users/page.tsx   (Server Component)
  │             │
  │             └─ lib/supabase-admin.ts → admin client (service_role key)
  │                    └─ supabase.auth.admin.listUsers()
  │
  └─ PATCH /api/admin/users/[id]
         │
         ├─ Verify caller is admin via supabase-server.ts (session cookie)
         └─ lib/supabase-admin.ts → adminClient.auth.admin.updateUserById(id, { ban_duration })
```

---

## 3. New File: `lib/supabase-admin.ts`

Creates a Supabase client authenticated with the `SUPABASE_SERVICE_ROLE_KEY`.
This client bypasses RLS and has full access to `auth.users` via the Admin API.

**Critical**: This file must only ever be imported by server-side code (Server Components,
Route Handlers, Server Actions). It must never be imported in any `'use client'` file.

```ts
/**
 * lib/supabase-admin.ts
 *
 * Creates a Supabase client that uses the service_role key.
 *
 * The service_role key gives full, unrestricted access to the database
 * and to Supabase's Auth Admin API (listUsers, updateUserById, etc.).
 *
 * SECURITY WARNING:
 *   This key bypasses ALL Row Level Security policies.
 *   - Never import this file in a Client Component ('use client').
 *   - Never expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 *   - The key must NOT start with NEXT_PUBLIC_ (that would leak it to the client).
 *
 * Usage:
 *   const adminClient = createSupabaseAdminClient();
 *   const { data: { users } } = await adminClient.auth.admin.listUsers();
 */

import { createClient } from '@supabase/supabase-js';

export function createSupabaseAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        // Disable automatic token refresh — this client is used for one-off
        // admin operations, not long-lived browser sessions.
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
```

---

## 4. New File: `app/(admin)/layout.tsx`

A Server Component layout that gates access to the entire `/admin/*` route group.
Any logged-in user who is NOT the admin is immediately redirected to `/`.

The `(admin)` folder name uses parentheses — it is a Next.js "route group" that
adds layout nesting without changing the URL. Pages inside are still at `/admin/users`,
not `/admin-group/admin/users`.

```tsx
/**
 * app/(admin)/layout.tsx
 *
 * Layout for all admin-only pages.
 *
 * This layout wraps every page under the (admin) route group:
 *   /admin/users
 *
 * It provides a second layer of admin protection (the first being middleware.ts
 * which ensures any session exists at all). This layout verifies the logged-in
 * user is specifically the administrator account.
 *
 * If a non-admin authenticated user somehow reaches /admin/*, they are
 * redirected to / before any page content is rendered.
 *
 * This is a Server Component — it reads the session from cookies on the server,
 * so no auth info ever travels to the browser for this check.
 */

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ADMIN_EMAIL } from '@/lib/constants';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Redirect non-admin users to the home page.
  // (Unauthenticated users are already redirected to /login by middleware.ts.)
  if (!user || user.email !== ADMIN_EMAIL) {
    redirect('/');
  }

  return <>{children}</>;
}
```

---

## 5. New File: `components/admin/UserActionButton.tsx`

A Client Component rendered inside each table row. Handles the browser-side fetch call
to `/api/admin/users/[id]` and updates the row's status label without a full page reload.

Uses local state to track the current status after toggling (optimistic UI).

```tsx
/**
 * components/admin/UserActionButton.tsx
 *
 * Enable / Disable button for a single user row in the admin panel.
 *
 * This is a Client Component because it:
 *   - Manages loading and error state with useState
 *   - Calls the /api/admin/users/[id] route handler on click
 *   - Updates the button label immediately after a successful toggle
 *
 * Props:
 *   userId       — the Supabase Auth UUID of the user to toggle
 *   initiallyDisabled — true if the user is currently banned, false if active
 */

'use client';

import { useState } from 'react';

interface UserActionButtonProps {
  userId:            string;
  initiallyDisabled: boolean;
}

export default function UserActionButton({ userId, initiallyDisabled }: UserActionButtonProps) {
  // Track the current disabled state locally so the UI updates immediately on success.
  const [isDisabled, setIsDisabled] = useState(initiallyDisabled);

  // True while the fetch request is in flight — prevents double-clicks.
  const [loading,  setLoading]  = useState(false);

  // Holds a short error message if the API call fails.
  const [error,    setError]    = useState('');

  async function handleToggle() {
    setLoading(true);
    setError('');

    const action = isDisabled ? 'enable' : 'disable';

    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ action }),
      });

      if (res.ok) {
        // Flip the local state — no page reload needed
        setIsDisabled(!isDisabled);
      } else {
        const body = await res.json();
        setError(body.error ?? 'Action failed. Please try again.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={handleToggle}
        disabled={loading}
        className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 ${
          isDisabled
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
        }`}
      >
        {loading ? 'Working…' : isDisabled ? 'Enable' : 'Disable'}
      </button>

      {/* Inline error — only shown when the last action failed */}
      {error && (
        <span className="text-xs text-rose-600">{error}</span>
      )}
    </div>
  );
}
```

---

## 6. New File: `app/(admin)/admin/users/page.tsx`

A Server Component that:
1. Fetches the full user list using the Admin API
2. Determines each user's status from `banned_until`
3. Renders a styled table with `UserActionButton` for each non-admin user

```tsx
/**
 * app/(admin)/admin/users/page.tsx
 *
 * Admin User Management Page (route: /admin/users).
 *
 * This page is only reachable by the administrator account.
 * The (admin)/layout.tsx above this component handles the access check.
 *
 * This is a Server Component — it fetches user data using the Admin Supabase
 * client (which uses the service_role key) before the page is sent to the
 * browser. The service_role key never leaves the server.
 *
 * Each user row shows:
 *   - Email address
 *   - Account status (Active / Disabled)
 *   - Account creation date
 *   - Last sign-in date
 *   - An Enable or Disable button (via the UserActionButton client component)
 *
 * The admin's own account row does not show an action button so they
 * cannot accidentally lock themselves out.
 */

import { createSupabaseAdminClient } from '@/lib/supabase-admin';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ADMIN_EMAIL } from '@/lib/constants';
import UserActionButton from '@/components/admin/UserActionButton';

/**
 * isUserBanned — returns true if the user's ban_until date is in the future.
 *
 * Supabase sets banned_until to a far-future date when a user is banned,
 * and to null (or a past date) when they are unbanned.
 */
function isUserBanned(bannedUntil: string | null | undefined): boolean {
  if (!bannedUntil) return false;
  return new Date(bannedUntil) > new Date();
}

/**
 * formatDate — converts an ISO date string to a readable local date.
 * Returns '—' if the date is null or undefined (e.g. never signed in).
 */
function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export default async function AdminUsersPage() {
  // Fetch the currently logged-in admin user (to identify their own row)
  const serverSupabase = createSupabaseServerClient();
  const { data: { user: adminUser } } = await serverSupabase.auth.getUser();

  // Fetch all registered users using the Admin API
  const adminClient = createSupabaseAdminClient();
  const { data: { users }, error } = await adminClient.auth.admin.listUsers({
    perPage: 1000,   // Fetch up to 1000 users — sufficient for this app's scale
  });

  if (error) {
    return (
      <div className="max-w-5xl mx-auto py-8">
        <p className="text-red-600 font-medium">Failed to load users: {error.message}</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">

      {/* Page header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          {users.length} registered {users.length === 1 ? 'user' : 'users'}.
          Disabled accounts cannot log in.
        </p>
      </div>

      {/* User table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">

          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Email</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Joined</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Last Sign-in</th>
              <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {users.map((user) => {
              const banned    = isUserBanned(user.banned_until);
              const isSelf    = user.email === ADMIN_EMAIL;

              return (
                <tr key={user.id} className="hover:bg-slate-50/50 transition-colors">

                  {/* Email — highlight admin row */}
                  <td className="px-6 py-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      {user.email ?? '(no email)'}
                      {isSelf && (
                        <span className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
                          Admin (you)
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Status badge */}
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      banned
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${banned ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                      {banned ? 'Disabled' : 'Active'}
                    </span>
                  </td>

                  {/* Joined date */}
                  <td className="px-6 py-4 text-slate-500">
                    {formatDate(user.created_at)}
                  </td>

                  {/* Last sign-in */}
                  <td className="px-6 py-4 text-slate-500">
                    {formatDate(user.last_sign_in_at)}
                  </td>

                  {/* Action button — hidden for admin's own row */}
                  <td className="px-6 py-4 text-right">
                    {isSelf ? (
                      <span className="text-xs text-slate-400 italic">—</span>
                    ) : (
                      <UserActionButton
                        userId={user.id}
                        initiallyDisabled={banned}
                      />
                    )}
                  </td>

                </tr>
              );
            })}
          </tbody>

        </table>
      </div>

    </div>
  );
}
```

---

## 7. New File: `app/api/admin/users/[id]/route.ts`

A Next.js Route Handler that accepts `PATCH` requests to toggle a user's ban status.

Security checks performed on every request:
1. Reads session from cookies → verifies caller is authenticated
2. Verifies caller's email matches `ADMIN_EMAIL` → returns 403 if not
3. Verifies target user is not the admin themselves → returns 400 if so

```ts
/**
 * app/api/admin/users/[id]/route.ts
 *
 * API Route Handler for toggling a user's enabled/disabled status.
 *
 * Method: PATCH
 * URL:    /api/admin/users/{userId}
 * Body:   { "action": "enable" | "disable" }
 *
 * Returns:
 *   200 { success: true }                — action completed
 *   400 { error: "..." }                 — bad request (invalid action or self-disable)
 *   403 { error: "Forbidden" }           — caller is not the admin
 *   500 { error: "..." }                 — Supabase Admin API error
 *
 * Security:
 *   1. The caller's session is read from the HTTP cookie (server-side only).
 *   2. Only cloudgisdeveloper@gmail.com may call this endpoint.
 *   3. The service_role key is used only here on the server — never in the browser.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { createSupabaseAdminClient } from '@/lib/supabase-admin';
import { ADMIN_EMAIL } from '@/lib/constants';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // ── Step 1: Verify caller is the admin ──────────────────────────────────
  // Read the session from the request cookie.
  // createSupabaseServerClient() uses the ANON key — safe for auth checks.
  const supabase = createSupabaseServerClient();
  const { data: { user: callerUser }, error: authError } = await supabase.auth.getUser();

  if (authError || !callerUser || callerUser.email !== ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // ── Step 2: Parse and validate the action ───────────────────────────────
  let action: string;
  try {
    const body = await request.json();
    action = body.action;
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (action !== 'enable' && action !== 'disable') {
    return NextResponse.json(
      { error: 'action must be "enable" or "disable"' },
      { status: 400 }
    );
  }

  // ── Step 3: Prevent admin from disabling their own account ──────────────
  if (params.id === callerUser.id) {
    return NextResponse.json(
      { error: 'You cannot disable your own account' },
      { status: 400 }
    );
  }

  // ── Step 4: Perform the ban / unban via Admin API ───────────────────────
  // ban_duration 'none'    = remove ban (enable the user)
  // ban_duration '876000h' = ban for 100 years (effectively permanent)
  const adminClient = createSupabaseAdminClient();
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    params.id,
    { ban_duration: action === 'disable' ? '876000h' : 'none' }
  );

  if (updateError) {
    console.error('Admin API error:', updateError);
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
```

---

## 8. Modified File: `components/NavBar.tsx`

Add an "Admin Panel" link that is visible only when the admin is logged in.
`ADMIN_EMAIL` and `isAdmin` are already computed in the existing NavBar — this is a
small additive change to the right-side button group.

```diff
  {/* Right side: user email + sign out + add script */}
  <div className="flex items-center gap-3">

+   {/* Admin Panel link — only visible to the administrator account */}
+   {isAdmin && (
+     <Link
+       href="/admin/users"
+       className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition-colors"
+     >
+       <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
+         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
+           d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
+       </svg>
+       Admin Panel
+     </Link>
+   )}

    {/* Show the signed-in user's email (and an Admin badge for the admin account) */}
```

---

## 9. Environment Variable

One new environment variable is required.

**`.env.local`** (local development):
```bash
# Existing
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...

# New — keep this secret; do NOT prefix with NEXT_PUBLIC_
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

**Vercel** (production): Add `SUPABASE_SERVICE_ROLE_KEY` in Project Settings → Environment
Variables. Mark it as server-only (do not expose to browser).

The service role key is found in: Supabase dashboard → Project Settings → API →
"service_role" under "Project API keys".

---

## 10. Middleware Update

`middleware.ts` currently redirects any unauthenticated user to `/login`. The `/admin/users`
route is already protected by this check (it is not a public route). No functional change to
`middleware.ts` is required.

The `(admin)/layout.tsx` provides the second layer: it verifies the logged-in user is the
admin. This is deliberately redundant — if one layer has a bug, the other still protects.

---

## 11. Files Changed Summary

| File | Type | Change |
|------|------|--------|
| `lib/supabase-admin.ts` | TS (new) | Admin Supabase client using `SUPABASE_SERVICE_ROLE_KEY` |
| `app/(admin)/layout.tsx` | TSX (new) | Admin route group layout — redirects non-admins to `/` |
| `app/(admin)/admin/users/page.tsx` | TSX (new) | User list page (Server Component) |
| `components/admin/UserActionButton.tsx` | TSX (new) | Enable/Disable toggle button (Client Component) |
| `app/api/admin/users/[id]/route.ts` | TS (new) | PATCH route handler — toggles user ban status |
| `components/NavBar.tsx` | TSX (modify) | Add "Admin Panel" link when admin is logged in |
| `.env.local` | env (modify) | Add `SUPABASE_SERVICE_ROLE_KEY` |

**Files NOT changed**: `middleware.ts` (already protects all non-public routes),
`supabase/schema.sql` (no DB changes needed — Supabase handles banning internally),
`types/script.ts` (no new types needed).

---

## 12. Acceptance Criteria (from Plan)

| # | Criteria | Verified by |
|---|----------|------------|
| AC-01 | `/admin/users` shows all registered users | Visit page as admin |
| AC-02 | Each row shows email, status, joined date, last sign-in | Visual inspection |
| AC-03 | Non-admin visiting `/admin/users` redirected to `/` | Log in as non-admin; visit URL |
| AC-04 | Admin clicks Disable → user is banned in Supabase | Check Supabase Auth dashboard |
| AC-05 | Disabled user is logged out / cannot log in | Test in separate browser |
| AC-06 | Admin clicks Enable → user is unbanned | Verify login works again |
| AC-07 | Admin's own row has no action button | Visual inspection |
| AC-08 | NavBar shows "Admin Panel" link when admin is logged in | Log in as admin |
| AC-09 | Service role key not visible in browser DevTools network tab | Inspect requests |
| AC-10 | PATCH `/api/admin/users/[id]` returns 403 for non-admin | Test with curl or Postman |

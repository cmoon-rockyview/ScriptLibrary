# Plan: Admin User Management

**Feature**: admin-user-management
**Phase**: Plan
**Date**: 2026-03-14
**Status**: In Progress
**References**: `RoughIdeas.md § 7-16`, `docs/01-plan/features/authentication.plan.md`,
               `docs/01-plan/features/user-script-isolation.plan.md`

---

## 1. Overview

Give the administrator account (`cloudgisdeveloper@gmail.com`) a dedicated Admin panel where
they can view all registered users and enable or disable any account at any time.

This builds on the existing Supabase Auth implementation and the `user-script-isolation` feature
(which already identifies the admin via `ADMIN_EMAIL`).

---

## 2. Problem Statement

Currently the admin can see all scripts (via RLS bypass) but has no visibility into who has
registered or any way to suspend a problem account. A user management panel with enable/disable
controls is needed.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Admin can view a list of all registered user accounts |
| P0 | Each user row shows: email, status (enabled/disabled), created date, last sign-in |
| P0 | Admin can disable any non-admin user account with one click |
| P0 | Admin can re-enable a disabled user account with one click |
| P0 | Admin cannot disable their own account |
| P1 | Disabled users are immediately unable to log in or use the app |
| P1 | Admin panel is inaccessible to non-admin users (redirected to `/`) |
| P2 | NavBar shows an "Admin Panel" link when the admin is logged in |
| P2 | User row shows script count (number of scripts owned by each user) |

---

## 4. Non-Goals

- No admin ability to delete user accounts (destructive — out of scope)
- No admin ability to reset passwords (Supabase handles that via email)
- No admin ability to create new accounts
- No audit log of admin actions (future feature)
- No bulk enable/disable (future feature)
- No pagination of user list for MVP (acceptable if user count stays small)

---

## 5. Technology

| Concern | Choice | Reason |
|---------|--------|--------|
| Read user list | `supabase.auth.admin.listUsers()` | Only the Admin API can read `auth.users` |
| Enable/disable user | `supabase.auth.admin.updateUserById(id, { ban_duration })` | Supabase's built-in ban mechanism — no extra table needed |
| Admin API client | New `lib/supabase-admin.ts` using `SUPABASE_SERVICE_ROLE_KEY` | Service role key required for Admin API; must NEVER reach the browser |
| Admin page | Next.js Server Component (`app/(admin)/admin/users/page.tsx`) | Keeps the service role key server-side only |
| Enable/disable action | Next.js API Route Handler (`app/api/admin/users/[id]/route.ts`) | Keeps the service role key server-side; easy to understand for beginners |
| Route protection | `middleware.ts` update + server-side check in the page | Double-layered: middleware redirects non-admins before the page renders |

---

## 6. How Supabase User Ban Works

Supabase Auth has a built-in "ban" mechanism:

```
Enable  user → ban_duration = 'none'     (no ban)
Disable user → ban_duration = '876000h'  (100 years ≈ permanent)
```

When a user is banned:
- `supabase.auth.getUser()` in `middleware.ts` returns an error for that session
- The middleware already redirects unauthenticated/invalid sessions to `/login`
- The banned user is automatically logged out on their next request
- They cannot log back in until re-enabled

No schema changes are needed — banning is handled entirely by Supabase Auth internals.

---

## 7. Security Requirements

The Supabase `service_role` key has **full database access and bypasses all RLS**.
It must be handled with extreme care:

1. Stored only in `SUPABASE_SERVICE_ROLE_KEY` environment variable — never hardcoded
2. Used only in server-side code:
   - `lib/supabase-admin.ts` — creates the admin client
   - `app/(admin)/admin/users/page.tsx` — Server Component (runs on server only)
   - `app/api/admin/users/[id]/route.ts` — Route Handler (runs on server only)
3. **Never imported in Client Components** (no `'use client'` file may import it)
4. The API route must verify the caller is the admin before executing any action

---

## 8. Admin Flow

```
Admin navigates to /admin/users
    │
    ▼
middleware.ts checks: is user logged in?
    │ No → redirect /login
    │ Yes ↓
    ▼
app/(admin)/layout.tsx checks: is user the admin?
    │ No → redirect /
    │ Yes ↓
    ▼
page.tsx (Server Component):
    - Creates admin Supabase client (service_role)
    - Calls supabase.auth.admin.listUsers()
    - Renders user table

Admin clicks Disable/Enable button
    │
    ▼
Client Component sends PATCH to /api/admin/users/[id]
    │
    ▼
Route Handler:
    - Verifies caller is admin (reads session cookie)
    - Calls supabase.auth.admin.updateUserById(id, { ban_duration })
    - Returns { success: true }
    │
    ▼
UI updates row status optimistically / re-fetches
```

---

## 9. New Files

```
lib/
└── supabase-admin.ts                   # Admin Supabase client (uses service_role key)

app/
├── (admin)/
│   ├── layout.tsx                      # Admin route group: enforces admin-only access
│   └── admin/
│       └── users/
│           └── page.tsx                # Admin user list page (Server Component)
└── api/
    └── admin/
        └── users/
            └── [id]/
                └── route.ts            # PATCH handler: toggle user ban status
```

---

## 10. Modified Files

```
middleware.ts                           # Add /admin/* to protected routes (already protected
                                        # as non-public — no functional change needed, but
                                        # document the admin route group for clarity)

components/NavBar.tsx                   # Add "Admin Panel" link when admin is logged in
                                        # (ADMIN_EMAIL already imported from user-script-isolation)

.env.local / Vercel env vars            # Add SUPABASE_SERVICE_ROLE_KEY
```

---

## 11. Environment Variables

```bash
# Existing (already in use)
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...

# New: required for Admin API (keep secret — never prefix with NEXT_PUBLIC_)
SUPABASE_SERVICE_ROLE_KEY=...
```

The service role key is available in: Supabase dashboard → Project Settings → API →
"service_role" (under "Project API keys").

---

## 12. User Data Displayed

| Column | Source | Notes |
|--------|--------|-------|
| Email | `user.email` | Primary identifier |
| Status | `user.banned_until` | `null` = enabled; future date = disabled |
| Joined | `user.created_at` | Formatted date |
| Last Sign-In | `user.last_sign_in_at` | Formatted date; may be null |
| Actions | — | Enable or Disable button (context-dependent) |

---

## 13. Acceptance Criteria

| # | Criteria |
|---|----------|
| AC-01 | Admin visiting `/admin/users` sees a table of all registered users |
| AC-02 | Each row shows email, status, joined date, last sign-in date |
| AC-03 | Non-admin user visiting `/admin/users` is redirected to `/` |
| AC-04 | Admin can click Disable → user's account is banned immediately |
| AC-05 | Disabled user attempting to use the app is redirected to `/login` |
| AC-06 | Admin can click Enable → user's account is unbanned immediately |
| AC-07 | Admin's own account row shows no Disable button |
| AC-08 | NavBar shows an "Admin Panel" link when admin is logged in |
| AC-09 | Service role key is never exposed in browser network requests or source |
| AC-10 | API route returns 403 if caller is not the admin |

---

## 14. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define scope and security model | This document |
| Design | Page layout, API contract, admin client spec, middleware update spec | `admin-user-management.design.md` |
| Do | Implement all new files and modifications | Working admin panel |
| Check | Gap analysis vs design | `admin-user-management.analysis.md` |
| Act | Fix gaps | Updated code |
| Report | Completion report | `admin-user-management.report.md` |

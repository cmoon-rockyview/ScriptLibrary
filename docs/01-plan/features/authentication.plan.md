# Plan: Authentication

**Feature**: authentication
**Phase**: Plan
**Date**: 2026-03-07
**Status**: In Progress
**References**: `RoughIdeas.md § 0. Authentification`, `docs/01-plan/features/script-library-mvp.plan.md`

---

## 1. Overview

Add email-based user registration and login to the Script Library application using **Supabase Auth**. Users must register with their email and password before accessing the app. The existing script data and UI must be updated to work with authenticated users.

---

## 2. Problem Statement

The current MVP has no authentication — all scripts are visible and editable by anyone who opens the app. Adding email auth ensures only registered users can access the library, and sets the foundation for true per-user script ownership in the future.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Users can register with email + password |
| P0 | Users can log in with email + password |
| P0 | Unauthenticated users are redirected to the login page |
| P0 | Authenticated users can access all existing script features |
| P0 | Users can log out |
| P1 | `created_by` and `updated_by` fields reflect the real user email instead of `'local_user'` |
| P2 | Supabase RLS (Row Level Security) policies protect the `scripts` table |

---

## 4. Non-Goals

- No social login (Google, GitHub) — email only for now
- No "forgot password" / password reset UI (Supabase provides this via email link — out of scope for MVP auth)
- No role-based access control (admin vs regular user)
- No per-user script isolation (all authenticated users share the same script library for now)
- No email verification requirement on sign-up (can be enabled later in Supabase dashboard)

---

## 5. Technology

| Concern | Choice | Reason |
|---------|--------|--------|
| Auth provider | Supabase Auth (built-in) | Already using Supabase; free tier; handles tokens, sessions, refresh |
| Auth client | `@supabase/ssr` | Official Supabase package for Next.js App Router with cookie-based sessions |
| Session storage | HTTP-only cookies (via `@supabase/ssr`) | Secure; survives page refresh; works with server components |
| Route protection | Next.js Middleware (`middleware.ts`) | Runs before every request; redirects unauthenticated users |

---

## 6. Auth Flow

```
┌──────────────────────────────────────────────────┐
│  User visits any page                            │
│          │                                       │
│  middleware.ts checks session cookie             │
│          │                                       │
│    ┌─────┴──────┐                                │
│    │            │                                │
│  Auth?        No auth                            │
│    │            │                                │
│  Allow       Redirect to /login                  │
│  request                                         │
└──────────────────────────────────────────────────┘

Register flow:
  /register → email + password form → supabase.auth.signUp()
            → success → redirect to /

Login flow:
  /login → email + password form → supabase.auth.signInWithPassword()
         → success → redirect to /
         → failure → show error message

Logout:
  NavBar "Sign Out" button → supabase.auth.signOut() → redirect to /login
```

---

## 7. Pages / Routes

| Route | Description | Protected? |
|-------|-------------|-----------|
| `/login` | Email + password login form | No (public) |
| `/register` | Email + password registration form | No (public) |
| `/` | Script list | Yes → redirect to `/login` |
| `/scripts/new` | Create script | Yes → redirect to `/login` |
| `/scripts/[id]` | Script detail | Yes → redirect to `/login` |
| `/scripts/[id]/edit` | Edit script | Yes → redirect to `/login` |

---

## 8. Data Model Changes

### 8.1 Supabase Auth (automatic)

Supabase Auth creates and manages the `auth.users` table automatically. No manual schema changes needed for the user table.

### 8.2 Scripts table: `created_by` / `updated_by`

Currently these default to `'local_user'`. After auth is added:
- On **create**: set `created_by = user.email` (from the authenticated session)
- On **update**: set `updated_by = user.email`
- Existing `'local_user'` records remain unchanged

No schema migration is needed — the column type stays `TEXT`.

### 8.3 RLS (Row Level Security) — P2

For the MVP auth scope, RLS can remain **disabled** while all authenticated users share one library. Enable RLS later when per-user script isolation is needed:

```sql
-- Future: enable per-user isolation
ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only see their own scripts"
  ON scripts FOR ALL
  USING (created_by = auth.uid()::text);
```

---

## 9. New Files

```
middleware.ts                        # Route protection — runs on every request
app/
├── login/
│   └── page.tsx                     # Login page (email + password)
├── register/
│   └── page.tsx                     # Registration page (email + password)
lib/
├── supabase-server.ts               # Server-side Supabase client (for Server Components)
├── supabase-middleware.ts           # Supabase client used inside middleware.ts
```

### Modified Files

```
lib/supabase.ts                      # Keep as browser client (unchanged)
components/NavBar.tsx                # Add user email display + Sign Out button
app/scripts/new/page.tsx             # Pass real user email to created_by
app/scripts/[id]/edit/page.tsx       # Pass real user email to updated_by
```

---

## 10. Dependencies

```bash
npm install @supabase/ssr
```

`@supabase/ssr` is the official Supabase package for server-side rendering with Next.js App Router. It replaces `@supabase/auth-helpers-nextjs` (deprecated). It handles cookie-based session storage which works with both server components and middleware.

---

## 11. Session Architecture

```
Browser ──cookie──► Next.js Middleware
                         │
                    Checks session
                         │
              ┌──────────┴──────────┐
              │                     │
         Valid session          No session
              │                     │
         Allow request        Redirect /login
              │
    Server Components
         (use supabase-server.ts to read session)
              │
    Client Components
         (use supabase.ts browser client for mutations)
```

---

## 12. Acceptance Criteria

| # | Criteria |
|---|----------|
| AC-01 | User can register with email + password via `/register` |
| AC-02 | User can log in with email + password via `/login` |
| AC-03 | Invalid credentials show a clear error message |
| AC-04 | Unauthenticated user visiting `/` is redirected to `/login` |
| AC-05 | After login, user is redirected to `/` |
| AC-06 | NavBar shows the logged-in user's email and a Sign Out button |
| AC-07 | Sign Out clears the session and redirects to `/login` |
| AC-08 | `created_by` / `updated_by` on new/edited scripts show the real user email |
| AC-09 | Existing scripts with `'local_user'` continue to display correctly |
| AC-10 | Session persists across page refresh (cookie-based) |

---

## 13. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define auth requirements and scope | This document |
| Design | Auth flow diagrams, component spec, middleware spec, Supabase config | `authentication.design.md` |
| Do | Implement Supabase Auth, middleware, login/register pages, NavBar update | Working auth |
| Check | Gap analysis vs design | `authentication.analysis.md` |
| Act | Fix gaps | Updated code |
| Report | Completion report | `authentication.report.md` |

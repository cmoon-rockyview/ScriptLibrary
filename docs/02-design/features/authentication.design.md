# Design: Authentication

**Feature**: authentication
**Phase**: Design
**Date**: 2026-03-07
**Status**: In Progress
**References**: `docs/01-plan/features/authentication.plan.md`

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Incoming HTTP Request                     │
│                            │                                │
│                    middleware.ts                             │
│                (runs before every page)                     │
│                            │                                │
│           ┌────────────────┴────────────────┐               │
│           │                                 │               │
│    Has valid session?                  No session           │
│           │                                 │               │
│    Allow through                   Is it /login or          │
│           │                         /register?              │
│           │                    ┌────────┴──────────┐        │
│           │                    │                   │        │
│           │                  Yes                   No       │
│           │                    │                   │        │
│           │              Allow through       Redirect       │
│           │                                 to /login       │
└───────────┼─────────────────────────────────────────────────┘
            │
    Next.js App Router
    ┌────────┴────────────────────────┐
    │  Server Components              │
    │  (use createServerClient)       │
    │                                 │
    │  Client Components              │
    │  (use createBrowserClient)      │
    └─────────────────────────────────┘
            │
    Supabase Auth API
    (manages sessions, tokens, refresh)
```

---

## 2. Supabase Client Architecture

`@supabase/ssr` provides three factory functions for different contexts. Each must be used in the correct place:

### 2.1 Browser Client — `lib/supabase.ts` (existing, updated)

```typescript
// lib/supabase.ts
// Used in: Client Components ('use client')
// Purpose: auth mutations (signIn, signUp, signOut) and script CRUD from the browser
// Cookie handling: automatic (reads/writes cookies via the browser)

import { createBrowserClient } from '@supabase/ssr';

export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
```

**Why replace `createClient` with `createBrowserClient`?**
`createBrowserClient` from `@supabase/ssr` automatically reads and writes the auth session from browser cookies, which allows the session to be shared with server components on the next request. The plain `createClient` stores the session in localStorage only, making it invisible to the server.

### 2.2 Server Client — `lib/supabase-server.ts` (new)

```typescript
// lib/supabase-server.ts
// Used in: Server Components and Route Handlers (async functions only)
// Purpose: read the current user session on the server before rendering a page
// Cookie handling: reads cookies from the incoming request via Next.js `cookies()`

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function createSupabaseServerClient() {
  // cookies() from 'next/headers' reads the HTTP request cookies.
  // This is how the server knows who the logged-in user is.
  const cookieStore = cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
      },
    }
  );
}
```

### 2.3 Middleware Client — `lib/supabase-middleware.ts` (new)

```typescript
// lib/supabase-middleware.ts
// Used in: middleware.ts ONLY
// Purpose: check session AND refresh expired tokens on every request
// Cookie handling: reads from request, writes refreshed tokens to response

import { createServerClient } from '@supabase/ssr';
import type { NextRequest, NextResponse } from 'next/server';

export function createSupabaseMiddlewareClient(
  request: NextRequest,
  response: NextResponse
) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Read cookies from the incoming request
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        // Write refreshed cookies to the outgoing response
        // This is critical — without this, tokens expire and users get logged out
        set(name: string, value: string, options) {
          request.cookies.set({ name, value, ...options });
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options) {
          request.cookies.set({ name, value: '', ...options });
          response.cookies.set({ name, value: '', ...options });
        },
      },
    }
  );
}
```

**Why a separate middleware client?**
The middleware runs before the request reaches any page. It must be able to write cookies back to the response (to refresh expired JWT tokens). Server components can only read cookies; middleware must both read and write.

---

## 3. Middleware Design — `middleware.ts`

```typescript
// middleware.ts  (placed in project root, next to package.json)
//
// Runs on EVERY request before the page renders.
// Responsibilities:
//   1. Refresh the Supabase session token if it has expired
//   2. Redirect unauthenticated users to /login
//   3. Redirect already-logged-in users away from /login and /register

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseMiddlewareClient } from '@/lib/supabase-middleware';

export async function middleware(request: NextRequest) {
  // Start with a passthrough response that we may modify
  const response = NextResponse.next({ request: { headers: request.headers } });

  // Create a middleware-specific Supabase client that can refresh tokens
  const supabase = createSupabaseMiddlewareClient(request, response);

  // getUser() validates the session and refreshes the token if needed.
  // IMPORTANT: always call getUser() not getSession() in middleware —
  // getSession() reads from cookie without re-validating with Supabase server.
  const { data: { user } } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Public routes that don't require authentication
  const isPublicRoute = pathname === '/login' || pathname === '/register';

  // If user is not logged in and trying to access a protected page → redirect to login
  if (!user && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // If user IS logged in and visits /login or /register → redirect to home
  if (user && isPublicRoute) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Otherwise, allow the request through (with potentially refreshed session cookie)
  return response;
}

// Tell Next.js which routes this middleware should run on.
// Exclude static files and Next.js internals to avoid unnecessary overhead.
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
```

---

## 4. Page Designs

### 4.1 Login Page — `app/login/page.tsx`

```
┌──────────────────────────────────────────┐
│           Script Library                 │
│                                          │
│         Sign in to your account          │
│                                          │
│  Email                                   │
│  [                                  ]    │
│                                          │
│  Password                                │
│  [                                  ]    │
│                                          │
│  [red error message if login fails  ]    │
│                                          │
│         [    Sign In    ]                │
│                                          │
│  Don't have an account? Register →       │
└──────────────────────────────────────────┘
```

**Behavior:**
- `'use client'` component
- On submit: call `supabase.auth.signInWithPassword({ email, password })`
- On success: `router.push('/')` then `router.refresh()`
- On error: display `error.message` inline (e.g. "Invalid login credentials")
- "Register →" link navigates to `/register`
- No NavBar on this page (layout wraps only authenticated pages — see section 6)

### 4.2 Register Page — `app/register/page.tsx`

```
┌──────────────────────────────────────────┐
│           Script Library                 │
│                                          │
│           Create your account            │
│                                          │
│  Email                                   │
│  [                                  ]    │
│                                          │
│  Password                                │
│  [                                  ]    │
│                                          │
│  Confirm Password                        │
│  [                                  ]    │
│                                          │
│  [red error message if fails        ]    │
│                                          │
│         [    Create Account    ]         │
│                                          │
│  Already have an account? Sign in →      │
└──────────────────────────────────────────┘
```

**Behavior:**
- `'use client'` component
- Client-side validation: passwords must match before calling Supabase
- On submit: call `supabase.auth.signUp({ email, password })`
- On success: `router.push('/')` (Supabase signs in automatically after sign-up)
- On error: display `error.message` inline
- "Sign in →" link navigates to `/login`

---

## 5. NavBar Update — `components/NavBar.tsx`

The NavBar must show the current user's email and a Sign Out button when authenticated.

```
┌──────────────────────────────────────────────────────────┐
│  Script Library          john@example.com  [Sign Out]    │
└──────────────────────────────────────────────────────────┘
```

**Design:**

```typescript
// NavBar becomes a Server Component (remove 'use client')
// It reads the session using createSupabaseServerClient()
// and passes the user email down to a SignOutButton client component

// NavBar.tsx (Server Component)
import { createSupabaseServerClient } from '@/lib/supabase-server';
import SignOutButton from './SignOutButton';

export default async function NavBar() {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <nav>
      <Link href="/">Script Library</Link>
      <div>
        {user && (
          <>
            <span>{user.email}</span>
            <SignOutButton />
          </>
        )}
        {user && <Link href="/scripts/new">+ Add Script</Link>}
      </div>
    </nav>
  );
}
```

```typescript
// components/SignOutButton.tsx  (Client Component — needs onClick)
'use client';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

export default function SignOutButton() {
  const router = useRouter();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return <button onClick={handleSignOut}>Sign Out</button>;
}
```

**Why split Server + Client?**
NavBar needs to read the session (server-only) but the Sign Out action needs `onClick` (client-only). Splitting into two components avoids the need for `'use client'` on NavBar, which would lose SSR benefits.

---

## 6. Layout Architecture

### Current (no auth)
```
app/layout.tsx  →  NavBar + {children}  (all pages)
```

### After auth
```
app/layout.tsx          →  minimal shell (no NavBar, no auth assumption)
app/(auth)/layout.tsx   →  login/register pages only (centered card, no NavBar)
app/(app)/layout.tsx    →  NavBar + {children} for authenticated pages
```

Route group folders `(auth)` and `(app)` use Next.js route groups (parentheses in folder name). They do **not** affect the URL — `/login` stays `/login`, not `/auth/login`.

```
app/
├── layout.tsx              # Root: html + body + fonts only
├── (auth)/
│   ├── layout.tsx          # Centered full-screen card layout, no NavBar
│   ├── login/
│   │   └── page.tsx
│   └── register/
│       └── page.tsx
└── (app)/
    ├── layout.tsx          # NavBar + main content wrapper
    ├── page.tsx            # Script list (was app/page.tsx)
    └── scripts/
        ├── new/page.tsx
        └── [id]/
            ├── page.tsx
            └── edit/page.tsx
```

---

## 7. `created_by` / `updated_by` Update

After auth, replace `DEFAULT_USER` with the real user email in two places:

### 7.1 Create page — `app/(app)/scripts/new/page.tsx`

```typescript
// Get the current user on the server before rendering
const supabase = createSupabaseServerClient();
const { data: { user } } = await supabase.auth.getUser();

// Pass the email into the form's onSubmit handler
// Then use it in the insert call:
.insert({
  ...data,
  created_by: user?.email ?? 'unknown',
  updated_by: user?.email ?? 'unknown',
})
```

### 7.2 Edit page — `app/(app)/scripts/[id]/edit/page.tsx`

```typescript
// In the update call:
.update({
  ...data,
  updated_by: user?.email ?? 'unknown',
  version_no: script.version_no + 1,
})
```

---

## 8. Component Inventory

| Component / File | Type | New/Modified | Purpose |
|-----------------|------|-------------|---------|
| `middleware.ts` | N/A | New | Route protection + token refresh |
| `lib/supabase.ts` | utility | Modified | Switch to `createBrowserClient` |
| `lib/supabase-server.ts` | utility | New | Server-side Supabase client factory |
| `lib/supabase-middleware.ts` | utility | New | Middleware-specific Supabase client |
| `app/layout.tsx` | Server | Modified | Stripped to html/body shell only |
| `app/(auth)/layout.tsx` | Server | New | Centered layout for login/register |
| `app/(auth)/login/page.tsx` | Client | New | Email + password login form |
| `app/(auth)/register/page.tsx` | Client | New | Email + password register form |
| `app/(app)/layout.tsx` | Server | New | NavBar wrapper for protected pages |
| `components/NavBar.tsx` | Server | Modified | Read session, show email |
| `components/SignOutButton.tsx` | Client | New | Sign out click handler |
| `app/(app)/scripts/new/page.tsx` | Client | Modified | Use real user email |
| `app/(app)/scripts/[id]/edit/page.tsx` | Client | Modified | Use real user email |

---

## 9. Implementation Order

| Step | File | Notes |
|------|------|-------|
| 1 | `npm install @supabase/ssr` | New dependency |
| 2 | `lib/supabase-middleware.ts` | No dependencies |
| 3 | `lib/supabase-server.ts` | No dependencies |
| 4 | `lib/supabase.ts` | Switch to `createBrowserClient` |
| 5 | `middleware.ts` | Depends on step 2 |
| 6 | `app/layout.tsx` | Strip to shell |
| 7 | `app/(auth)/layout.tsx` | Auth card layout |
| 8 | `app/(auth)/login/page.tsx` | Depends on step 4 |
| 9 | `app/(auth)/register/page.tsx` | Depends on step 4 |
| 10 | `app/(app)/layout.tsx` | Depends on step 3 |
| 11 | `components/SignOutButton.tsx` | Depends on step 4 |
| 12 | `components/NavBar.tsx` | Depends on steps 3, 11 |
| 13 | Move `app/page.tsx` → `app/(app)/page.tsx` | Move file |
| 14 | Move `app/scripts/` → `app/(app)/scripts/` | Move folder |
| 15 | Update `created_by` in new/edit pages | Depends on step 3 |
| 16 | `npm run build` + smoke test | Verify no TS errors |

---

## 10. Supabase Dashboard Configuration

Before running the app, configure these in the Supabase dashboard:

| Setting | Location | Value |
|---------|----------|-------|
| Site URL | Auth → URL Configuration | `http://localhost:3000` |
| Redirect URLs | Auth → URL Configuration | `http://localhost:3000/**` |
| Email confirmations | Auth → Providers → Email | Disable for MVP (enable later) |

Disabling email confirmation means users can log in immediately after sign-up without needing to check their inbox.

---

## 11. Acceptance Criteria Traceability

| AC | Criteria | Design Component |
|----|----------|-----------------|
| AC-01 | Register with email + password | `/register` page + `supabase.auth.signUp()` |
| AC-02 | Login with email + password | `/login` page + `supabase.auth.signInWithPassword()` |
| AC-03 | Invalid credentials show error | Inline error state in login/register pages |
| AC-04 | Unauthenticated → redirect to `/login` | `middleware.ts` route guard |
| AC-05 | After login → redirect to `/` | `router.push('/')` in login page |
| AC-06 | NavBar shows email + Sign Out | `NavBar.tsx` (server) + `SignOutButton.tsx` (client) |
| AC-07 | Sign Out clears session → `/login` | `SignOutButton` → `signOut()` + `router.push('/login')` |
| AC-08 | `created_by`/`updated_by` = real email | Updated new/edit pages using `createSupabaseServerClient` |
| AC-09 | Old `'local_user'` records display OK | No schema change; column stays `TEXT` |
| AC-10 | Session persists across refresh | `@supabase/ssr` cookie-based session |

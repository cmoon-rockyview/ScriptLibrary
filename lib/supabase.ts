/**
 * lib/supabase.ts
 *
 * Creates and exports the Supabase browser client for use in Client Components.
 *
 * After adding authentication with @supabase/ssr, we switch from `createClient`
 * (which stores sessions in localStorage) to `createBrowserClient` (which stores
 * sessions in cookies). Cookies are readable by the server, which means Server
 * Components and middleware can verify the session on every request.
 *
 * When to use this file:
 *   - Client Components ('use client') that call Supabase directly
 *   - Auth mutations: signIn, signUp, signOut (must happen in the browser)
 *   - Script CRUD from Client Components (create, update, delete)
 *
 * When NOT to use this file:
 *   - Server Components → use lib/supabase-server.ts instead
 *   - middleware.ts → use lib/supabase-middleware.ts instead
 */

import { createBrowserClient } from '@supabase/ssr';

export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

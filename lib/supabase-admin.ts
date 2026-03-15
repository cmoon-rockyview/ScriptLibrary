/**
 * lib/supabase-admin.ts
 *
 * Creates a Supabase client authenticated with the service_role key.
 *
 * The service_role key gives the client full, unrestricted access to the
 * database AND to Supabase's Auth Admin API (listUsers, updateUserById, etc.).
 * This is required for admin operations that the regular anon-key client
 * cannot perform, such as reading auth.users or banning/unbanning accounts.
 *
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  SECURITY WARNING — READ BEFORE USING THIS FILE                 ║
 * ║                                                                  ║
 * ║  The service_role key bypasses ALL Row Level Security policies.  ║
 * ║  Treat it like a database root password.                        ║
 * ║                                                                  ║
 * ║  Rules:                                                          ║
 * ║  1. NEVER import this file in a Client Component ('use client'). ║
 * ║  2. NEVER prefix SUPABASE_SERVICE_ROLE_KEY with NEXT_PUBLIC_.   ║
 * ║     (That prefix exposes env vars to the browser bundle.)       ║
 * ║  3. Only use in: Server Components, Route Handlers, or          ║
 * ║     Server Actions — i.e., code that runs on the server only.   ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * Usage (Server Component or Route Handler only):
 *   const adminClient = createSupabaseAdminClient();
 *   const { data: { users } } = await adminClient.auth.admin.listUsers();
 */

import { createClient } from '@supabase/supabase-js';

export function createSupabaseAdminClient() {
  return createClient(
    // The public project URL — same as the regular client
    process.env.NEXT_PUBLIC_SUPABASE_URL!,

    // The service_role key — NEVER expose this to the browser.
    // Store it in .env.local (local dev) or Vercel Environment Variables (production).
    process.env.SUPABASE_SERVICE_ROLE_KEY!,

    {
      auth: {
        // Disable automatic token refresh — this client is used for one-off
        // server-side admin operations, not for managing a browser session.
        autoRefreshToken: false,

        // Do not store session data — again, this is a server-side-only client.
        persistSession: false,
      },
    }
  );
}

/**
 * lib/supabase-server.ts
 *
 * Creates a Supabase client for use in Server Components and Server Actions.
 *
 * In Next.js App Router, Server Components run on the server — they don't have
 * access to the browser. To read the current user's session, the server must
 * read it from the HTTP request cookies.
 *
 * This function uses Next.js's `cookies()` helper (from 'next/headers') to
 * read the request cookies, then passes them to the Supabase client so it
 * can find the session and return the logged-in user.
 *
 * Usage:
 *   const supabase = createSupabaseServerClient();
 *   const { data: { user } } = await supabase.auth.getUser();
 *
 * Important:
 *   - Only call this in Server Components or async server functions.
 *   - Do NOT use this in Client Components ('use client') — use lib/supabase.ts there.
 *   - Do NOT use this in middleware.ts — use lib/supabase-middleware.ts there.
 */

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function createSupabaseServerClient() {
  // cookies() reads the HTTP cookies from the current request.
  // This is how the server knows which user is logged in.
  const cookieStore = cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Provide the cookie value to the Supabase client so it can decode the session
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        // Server components cannot set cookies (only middleware and route handlers can).
        // These are no-ops but required by the @supabase/ssr interface.
        set() {},
        remove() {},
      },
    }
  );
}

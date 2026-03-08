/**
 * lib/supabase-middleware.ts
 *
 * Creates a Supabase client specifically for use inside middleware.ts.
 *
 * Why a separate client for middleware?
 * Middleware runs before any page is rendered. It must be able to:
 *   1. Read the session cookie from the incoming request
 *   2. Write a refreshed session cookie back to the outgoing response
 *
 * Regular server components can only read cookies (they don't control the response).
 * This client is the only one that can both read AND write cookies, which is
 * necessary to silently refresh expired JWT tokens without logging the user out.
 *
 * Usage: createSupabaseMiddlewareClient(request, response)
 * Only call this from middleware.ts — do not use it in pages or components.
 */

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
        // Read cookies from the incoming HTTP request
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        // Write cookies to BOTH the request and response objects.
        // Writing to the request allows server components further down the chain
        // to immediately see the refreshed token in the same request cycle.
        // Writing to the response sends the new cookie back to the browser.
        set(name: string, value: string, options: Record<string, unknown>) {
          request.cookies.set({ name, value, ...options } as never);
          response.cookies.set({ name, value, ...options } as never);
        },
        // Remove a cookie by setting it to an empty value
        remove(name: string, options: Record<string, unknown>) {
          request.cookies.set({ name, value: '', ...options } as never);
          response.cookies.set({ name, value: '', ...options } as never);
        },
      },
    }
  );
}

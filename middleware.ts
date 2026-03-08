/**
 * middleware.ts
 *
 * Next.js Middleware — runs on the server before EVERY page request.
 *
 * This file has two jobs:
 *
 * Job 1 — Refresh the auth session token
 *   Supabase JWT tokens expire after a short time (default 1 hour).
 *   The Supabase client in the middleware silently refreshes expired tokens
 *   and writes the new token back to the browser cookie.
 *   Without this, users would be randomly logged out when their token expires.
 *
 * Job 2 — Protect routes
 *   If the user has no valid session:
 *     → Redirect them to /login
 *   If the user IS logged in and tries to visit /login or /register:
 *     → Redirect them to / (no need to see the login page again)
 *
 * IMPORTANT: We use supabase.auth.getUser() not getSession().
 *   getSession() only reads the local cookie without re-validating with Supabase.
 *   getUser() makes a real API call to verify the token is still valid.
 *   This is more secure because a deleted or banned user will be properly denied.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseMiddlewareClient } from '@/lib/supabase-middleware';

export async function middleware(request: NextRequest) {
  // Start with a passthrough response.
  // We may modify it (add refreshed cookies) before returning.
  const response = NextResponse.next({
    request: { headers: request.headers },
  });

  // Create the middleware Supabase client — the only client that can refresh tokens
  const supabase = createSupabaseMiddlewareClient(request, response);

  // Verify the session with Supabase's auth server.
  // This also refreshes the token and writes the new cookie to `response` if needed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // Pages that do not require authentication (public routes)
  const isPublicRoute = pathname === '/login' || pathname === '/register';

  // If there is no logged-in user and the page requires auth → redirect to /login
  if (!user && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // If the user is already logged in and visits /login or /register → go home
  // (No need to show auth pages to someone who is already signed in)
  if (user && isPublicRoute) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // All good — pass the request through with potentially refreshed cookies
  return response;
}

/**
 * Matcher configuration — tells Next.js which routes to run this middleware on.
 *
 * We exclude:
 *   - _next/static  : CSS, JS, image files served by Next.js
 *   - _next/image   : Next.js image optimization responses
 *   - favicon.ico   : Browser tab icon
 *   - Image formats : .svg, .png, .jpg, etc.
 *
 * Everything else (all pages) goes through the middleware.
 */
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};

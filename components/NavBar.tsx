/**
 * components/NavBar.tsx
 *
 * The top navigation bar shown on all protected pages.
 *
 * This is a Server Component — no 'use client' directive.
 * It reads the current user session from Supabase on the server,
 * which means it always has accurate session data without a client-side fetch.
 *
 * It renders:
 *   - App title (links to home)
 *   - User email (read from the server session)
 *   - SignOutButton (a Client Component for the browser-side sign-out call)
 *   - Add Script button
 *
 * Why Server Component?
 *   Reading the session server-side avoids a flash of unauthenticated UI.
 *   The NavBar renders with the correct user info from the very first paint.
 */

import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import SignOutButton from './SignOutButton';

export default async function NavBar() {
  // Read the current user from the server-side Supabase client.
  // This is fast — it reads from the cookie, no extra network call.
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">

        {/* App title — clicking takes you back to the script list */}
        <Link
          href="/"
          className="text-xl font-bold tracking-tight text-slate-900 hover:text-indigo-600 transition-colors"
        >
          Script Library
        </Link>

        {/* Right side: user email + sign out + add script */}
        <div className="flex items-center gap-4">

          {/* Show the signed-in user's email */}
          {user && (
            <span className="text-sm text-slate-500 hidden sm:block">
              {user.email}
            </span>
          )}

          {/* Sign out — Client Component handles the browser-side auth call */}
          <SignOutButton />

          {/* Add Script button */}
          <Link
            href="/scripts/new"
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-xl shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5"
          >
            + Add Script
          </Link>

        </div>
      </div>
    </nav>
  );
}

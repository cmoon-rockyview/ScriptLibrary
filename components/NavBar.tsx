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
import ThemeToggle from './ThemeToggle';
import ThemePicker from './ThemePicker';
import { ADMIN_EMAIL } from '@/lib/constants';

export default async function NavBar() {
  // Read the current user from the server-side Supabase client.
  // This is fast — it reads from the cookie, no extra network call.
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // isAdmin: true when the logged-in user is the designated administrator account.
  // The admin can view and manage all users' scripts — indicated by a NavBar badge.
  const isAdmin = user?.email === ADMIN_EMAIL;

  return (
    <nav className="sticky top-0 z-50 bg-gradient-to-r from-white via-accent-50/95 to-fuchsia-50/60 dark:from-slate-900 dark:via-accent-950/80 dark:to-slate-900 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-700/50 shadow-sm transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between">

        {/* App logo + title — clicking takes you back to the script list */}
        <Link
          href="/"
          className="flex items-center gap-3 group"
        >
          <div className="w-9 h-9 bg-gradient-to-br from-accent-500 to-accent-600 rounded-xl shadow-lg shadow-accent-500/25 flex items-center justify-center transform group-hover:scale-105 transition-all duration-300">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4 4" />
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-accent-500 via-accent-600 to-accent-700 bg-clip-text text-transparent transition-all duration-300">
            Script Library
          </span>
        </Link>

        {/* Right side: admin panel link + user email + sign out + add script */}
        <div className="flex items-center gap-3">

          {/* Admin Panel link — only shown when the administrator is logged in.
              Links to /admin/users where the admin can manage all user accounts. */}
          {isAdmin && (
            <Link
              href="/admin/users"
              className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition-colors"
            >
              {/* People / users icon */}
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              Admin Panel
            </Link>
          )}

          {/* Show the signed-in user's email (and an Admin badge for the admin account) */}
          {user && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 rounded-full">
              <div className="w-7 h-7 bg-gradient-to-br from-accent-500 to-accent-600 rounded-full flex items-center justify-center text-xs font-semibold text-white shadow-md">
                {user.email.charAt(0).toUpperCase()}
              </div>
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {user.email.split('@')[0]}
              </span>
              {/* Admin badge — only visible when the administrator account is logged in */}
              {isAdmin && (
                <span className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
                  Admin
                </span>
              )}
            </div>
          )}

          {/* Color theme picker */}
          <ThemePicker />

          {/* Dark / light mode toggle */}
          <ThemeToggle />

          {/* Sign out — Client Component handles the browser-side auth call */}
          <SignOutButton />

          {/* Add Script button */}
          <Link
            href="/scripts/new"
            className="flex items-center gap-2 bg-gradient-to-r from-accent-600 to-accent-700 hover:from-accent-700 hover:to-accent-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-lg shadow-accent-500/30 hover:shadow-xl hover:shadow-accent-500/40 hover:-translate-y-0.5 transition-all duration-300"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add Script</span>
          </Link>

        </div>
      </div>
    </nav>
  );
}

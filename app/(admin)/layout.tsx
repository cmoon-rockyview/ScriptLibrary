/**
 * app/(admin)/layout.tsx
 *
 * Layout for all admin-only pages.
 *
 * The (admin) folder is a Next.js "route group" — the parentheses mean this
 * folder only affects layout nesting, not the URL structure.
 * Pages inside are accessible at /admin/users, NOT /admin-group/admin/users.
 *
 * This layout provides TWO things:
 *
 * 1. ADMIN GATE (most important):
 *    It checks whether the logged-in user is the designated administrator.
 *    If not, the user is immediately redirected to / before any page content
 *    renders. This is a second layer of protection — middleware.ts already
 *    ensures any session exists; this layout ensures it is the admin's session.
 *
 * 2. SHARED LAYOUT for all /admin/* pages:
 *    Currently just renders {children} — can be extended later to add a
 *    persistent admin sidebar or header if the admin panel grows.
 *
 * This is a Server Component — the admin check happens on the server before
 * the browser receives any HTML. No auth information is visible to the browser.
 */

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ADMIN_EMAIL } from '@/lib/constants';
import NavBar from '@/components/NavBar';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Read the current user from the server-side Supabase client.
  // This reads from the HTTP cookie set by @supabase/ssr — no extra network call.
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Redirect to home if:
  //   - No session at all (middleware should have caught this, but double-check)
  //   - Session exists but is not the admin account
  if (!user || user.email !== ADMIN_EMAIL) {
    redirect('/');
  }

  // Admin confirmed — render the page inside the shared app layout
  return (
    <>
      <NavBar />
      <main className="min-h-screen max-w-7xl mx-auto px-4 sm:px-6 py-8 bg-gradient-to-br from-slate-50 via-white to-violet-50/30">
        {children}
      </main>
    </>
  );
}

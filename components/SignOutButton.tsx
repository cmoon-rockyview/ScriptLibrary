/**
 * components/SignOutButton.tsx
 *
 * A Client Component button that signs the user out when clicked.
 *
 * Why a separate component?
 *   NavBar is a Server Component (so it can read the session from the server).
 *   But sign-out requires calling supabase.auth.signOut() in the browser.
 *   We can't call browser APIs in a Server Component.
 *
 *   By extracting this into a small Client Component, we keep NavBar as a
 *   Server Component and still get the interactive sign-out behavior.
 *
 * After sign-out:
 *   router.push('/login') redirects to the login page.
 *   router.refresh() forces Next.js to re-run server components with the cleared session.
 */

'use client';

import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function SignOutButton() {
  const router = useRouter();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <button
      onClick={handleSignOut}
      className="text-sm font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors"
    >
      Sign Out
    </button>
  );
}

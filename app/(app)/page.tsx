/**
 * app/(app)/page.tsx
 *
 * The Script List Page — the home page of the application (route: "/").
 *
 * This is a Server Component (no 'use client' directive).
 * It fetches all non-deleted scripts from Supabase on the server,
 * then passes them to <ScriptList> for client-side search and filtering.
 *
 * Uses createSupabaseServerClient() (cookie-based) so that the Supabase
 * request is made in the context of the authenticated user's session.
 * This is important for Row Level Security (RLS) — the server client
 * sends the user's auth token with every query.
 */

import { unstable_noStore as noStore } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import ScriptList from '@/components/ScriptList';
import type { Script } from '@/types/script';

// Force dynamic rendering so the list is always up to date.
export const dynamic = 'force-dynamic';

export default async function ScriptListPage() {
  // Disable Next.js data caching so fresh data is fetched on every request.
  noStore();

  const supabase = createSupabaseServerClient();

  // Fetch all non-deleted scripts, newest first.
  const { data, error } = await supabase
    .from('scripts')
    .select('id, title, script_type, full_script, task, purpose, note, tags, created_at, updated_at, version_no, created_by, updated_by, is_deleted')
    .eq('is_deleted', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching scripts:', error);
    return (
      <div className="text-center py-16">
        <p className="text-red-600 font-medium">Failed to load scripts.</p>
        <p className="text-slate-500 text-sm mt-1">
          Please check your Supabase connection and try again.
        </p>
        <p className="text-slate-400 text-xs mt-2 font-mono">{error.message}</p>
      </div>
    );
  }

  const scripts = (data ?? []) as Script[];

  return (
    <div>
      <ScriptList initialScripts={scripts} />
    </div>
  );
}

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
import type { Script, Folder } from '@/types/script';

// Force dynamic rendering so the list is always up to date.
export const dynamic = 'force-dynamic';

export default async function ScriptListPage() {
  // Disable Next.js data caching so fresh data is fetched on every request.
  noStore();

  const supabase = createSupabaseServerClient();

  // Fetch scripts and folders in parallel for a faster page load.
  // Promise.all runs both requests at the same time instead of one after the other.
  const [
    { data: scriptData, error: scriptError },
    { data: folderData },
  ] = await Promise.all([
    supabase
      .from('scripts')
      .select('id, title, script_type, full_script, task, purpose, note, tags, folder_id, created_at, updated_at, version_no, created_by, updated_by, is_deleted')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false }),

    supabase
      .from('folders')
      .select('*')
      .eq('is_deleted', false)
      .order('name', { ascending: true }),
  ]);

  if (scriptError) {
    console.error('Error fetching scripts:', scriptError);
    return (
      <div className="text-center py-20">
        <div className="w-16 h-16 mx-auto mb-4 bg-rose-100 rounded-2xl flex items-center justify-center">
          <svg className="w-8 h-8 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h6m-6 0H6v6m0 4h6m-6 0h6v6m0 4h6" />
          </svg>
        </div>
        <p className="text-rose-600 font-semibold">Failed to load scripts.</p>
        <p className="text-slate-500 text-sm mt-2">
          Please check your Supabase connection and try again.
        </p>
        <p className="text-slate-400 text-xs mt-3 font-mono">{scriptError.message}</p>
      </div>
    );
  }

  const scripts = (scriptData ?? []) as Script[];
  const folders = (folderData ?? []) as Folder[];

  return (
    <div>
      <ScriptList initialScripts={scripts} initialFolders={folders} />
    </div>
  );
}

/**
 * app/(app)/scripts/[id]/page.tsx
 *
 * The Script Detail Page (route: "/scripts/[id]").
 *
 * Shows the full details of a single script.
 * Uses createSupabaseServerClient() so the query runs with the user's session
 * (required for Row Level Security).
 *
 * This is a Server Component — it fetches the script on the server before rendering.
 * The Edit and Delete actions are handled by ScriptDetailActions (Client Component).
 */

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import ScriptPreview from '@/components/ScriptPreview';
import CopyButton from '@/components/CopyButton';
import ScriptDetailActions from './ScriptDetailActions';
import TagBadge from '@/components/TagBadge';
import type { Script } from '@/types/script';

interface ScriptDetailPageProps {
  params: { id: string };
}

export default async function ScriptDetailPage({ params }: ScriptDetailPageProps) {
  noStore();

  const supabase = createSupabaseServerClient();

  const { data, error } = await supabase
    .from('scripts')
    .select('*')
    .eq('id', params.id)
    .eq('is_deleted', false)
    .single();

  if (error || !data) {
    notFound();
  }

  const script = data as Script;

  return (
    <div className="max-w-4xl mx-auto">

      {/* Back link */}
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-6 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to list
      </Link>

      {/* Main card */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">

        {/* Header section */}
        <div className="p-6 border-b border-slate-100">

          <h1 className="text-2xl font-bold text-slate-900 leading-tight mb-3">
            {script.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <span className="inline-block bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-1 rounded-full">
              {script.script_type}
            </span>
            <span>v{script.version_no}</span>
            <span>•</span>
            <span>Created {new Date(script.created_at).toLocaleDateString()}</span>
            {script.updated_at !== script.created_at && (
              <>
                <span>•</span>
                <span>Updated {new Date(script.updated_at).toLocaleDateString()}</span>
              </>
            )}
            <span>•</span>
            <span>{script.created_by}</span>
          </div>

          {script.tags && script.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {script.tags.map((tag) => (
                <TagBadge key={tag} tag={tag} />
              ))}
            </div>
          )}
        </div>

        {/* Task, Purpose and Note section */}
        {(script.task || script.purpose || script.note) && (
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 space-y-3">
            {script.task && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Task</p>
                <p className="text-sm text-slate-700">{script.task}</p>
              </div>
            )}
            {script.purpose && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Purpose</p>
                <p className="text-sm text-slate-700">{script.purpose}</p>
              </div>
            )}
            {script.note && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Note</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{script.note}</p>
              </div>
            )}
          </div>
        )}

        {/* Script preview section */}
        <div className="p-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Script</p>
            <CopyButton text={script.full_script} label="Copy Script" />
          </div>
          <ScriptPreview
            script={script.full_script}
            scriptType={script.script_type}
          />
        </div>

        {/* Footer: Edit and Delete buttons */}
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <ScriptDetailActions scriptId={script.id} scriptTitle={script.title} />
        </div>

      </div>
    </div>
  );
}

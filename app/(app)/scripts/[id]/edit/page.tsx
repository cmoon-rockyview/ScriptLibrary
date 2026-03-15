/**
 * app/(app)/scripts/[id]/edit/page.tsx
 *
 * The Edit Script Page (route: "/scripts/[id]/edit").
 *
 * Loads the existing script data and pre-fills ScriptForm.
 * On submit, updates the Supabase record, increments version_no,
 * and records the current user's email as updated_by.
 *
 * This is a Client Component because it uses useEffect to fetch on mount,
 * manages form state, and calls Supabase mutations from the browser.
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ScriptForm from '@/components/ScriptForm';
import type { Script, Folder, CreateScriptInput } from '@/types/script';

interface EditScriptPageProps {
  params: { id: string };
}

export default function EditScriptPage({ params }: EditScriptPageProps) {
  const router = useRouter();

  const [script, setScript] = useState<Script | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    async function fetchData() {
      // Fetch the script and the folder list in parallel
      const [{ data: scriptData, error: scriptError }, { data: folderData }] =
        await Promise.all([
          supabase
            .from('scripts')
            .select('*')
            .eq('id', params.id)
            .eq('is_deleted', false)
            .single(),
          supabase
            .from('folders')
            .select('id, name, created_by, created_at, updated_at, is_deleted')
            .eq('is_deleted', false)
            .order('name'),
        ]);

      if (scriptError || !scriptData) {
        setLoadError('Script not found.');
      } else {
        setScript(scriptData as Script);
      }

      setFolders((folderData ?? []) as Folder[]);
      setLoading(false);
    }

    fetchData();
  }, [params.id]);

  async function handleSubmit(data: CreateScriptInput) {
    if (!script) return;

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const userEmail = user?.email ?? 'unknown';

      const { error } = await supabase
        .from('scripts')
        .update({
          title: data.title,
          script_type: data.script_type,
          full_script: data.full_script ?? null,
          purpose: data.purpose ?? null,
          note: data.note ?? null,
          tags: data.tags ?? [],
          folder_id: data.folder_id ?? null,
          updated_by: userEmail,
          version_no: script.version_no + 1,
        })
        .eq('id', script.id);

      if (error) {
        console.error('Error updating script:', error);
        setSubmitError('Failed to update script: ' + error.message);
        return;
      }

      router.push('/');
      router.refresh();

    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="text-center py-16 text-slate-400">
          <p>Loading script...</p>
        </div>
      </div>
    );
  }

  if (loadError || !script) {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="text-center py-16">
          <p className="text-red-600 font-medium">Script not found.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Edit Script</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Currently at version {script.version_no}. Saving will increment to v{script.version_no + 1}.
        </p>
      </div>

      {submitError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {submitError}
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-6">
        <ScriptForm
          initialValues={{
            title: script.title,
            script_type: script.script_type,
            full_script: script.full_script ?? '',
            purpose: script.purpose ?? '',
            note: script.note ?? '',
            tags: script.tags ?? [],
            folder_id: script.folder_id ?? null,
          }}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          submitLabel="Update Script"
          availableFolders={folders}
        />
      </div>
    </div>
  );
}

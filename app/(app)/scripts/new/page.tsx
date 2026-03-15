/**
 * app/(app)/scripts/new/page.tsx
 *
 * The Create Script Page (route: "/scripts/new").
 *
 * Allows the authenticated user to add a new script to the library.
 * On submit, inserts the new script into Supabase using the user's email
 * as created_by / updated_by (instead of the old DEFAULT_USER placeholder).
 *
 * This is a Client Component because it:
 *   - Manages form submission state
 *   - Calls supabase.auth.getUser() in the browser to get the current user
 *   - Calls supabase.from('scripts').insert() from the browser
 *   - Uses useRouter for navigation after save
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ScriptForm from '@/components/ScriptForm';
import type { CreateScriptInput, Folder } from '@/types/script';

export default function CreateScriptPage() {
  const router = useRouter();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Folders for the folder assignment dropdown
  const [folders, setFolders] = useState<Folder[]>([]);

  useEffect(() => {
    supabase
      .from('folders')
      .select('*')
      .eq('is_deleted', false)
      .order('name', { ascending: true })
      .then(({ data }) => {
        if (data) setFolders(data as Folder[]);
      });
  }, []);

  function handleFolderCreated(folder: Folder) {
    setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
  }

  async function handleSubmit(data: CreateScriptInput) {
    setIsSubmitting(true);
    setSubmitError('');

    try {
      // Get the current user so we can record their ID and email on the new script.
      // user.id  → user_id column (UUID): required for RLS — the DB uses this to filter rows per user.
      // user.email → created_by / updated_by columns (TEXT): human-readable display string.
      const { data: { user } } = await supabase.auth.getUser();
      const userEmail = user?.email ?? 'unknown';

      const { data: newScript, error } = await supabase
        .from('scripts')
        .insert({
          title: data.title,
          script_type: data.script_type,
          full_script: data.full_script ?? null,
          purpose: data.purpose ?? null,
          note: data.note ?? null,
          tags: data.tags ?? [],
          folder_id: data.folder_id ?? null,
          user_id: user?.id ?? null,   // RLS: ties this script to the creating user
          created_by: userEmail,
          updated_by: userEmail,
          version_no: 1,
        })
        .select('id')
        .single();

      if (error) {
        console.error('Error creating script:', error);
        setSubmitError('Failed to save script: ' + error.message);
        return;
      }

      router.push(`/scripts/${newScript.id}`);

    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Add New Script</h1>
        <p className="text-sm text-slate-500 mt-1">
          Fill in the details below to save a new script to your library.
        </p>
      </div>

      {submitError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {submitError}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <ScriptForm
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          submitLabel="Save Script"
          availableFolders={folders}
          onFolderCreated={handleFolderCreated}
        />
      </div>
    </div>
  );
}

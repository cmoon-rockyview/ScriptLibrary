/**
 * app/(app)/scripts/[id]/ScriptDetailActions.tsx
 *
 * Client Component for the Edit and Delete buttons on the Script Detail page.
 *
 * Extracted from the Server Component parent so we can use useState and
 * call Supabase mutations from the browser.
 *
 * Uses supabase.auth.getUser() to get the current user's email for updated_by,
 * replacing the old DEFAULT_USER placeholder.
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';

interface ScriptDetailActionsProps {
  scriptId: string;
  scriptTitle: string;
}

export default function ScriptDetailActions({ scriptId, scriptTitle }: ScriptDetailActionsProps) {
  const router = useRouter();

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    setIsDeleting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const userEmail = user?.email ?? 'unknown';

      const { error } = await supabase
        .from('scripts')
        .update({
          is_deleted: true,
          updated_by: userEmail,
        })
        .eq('id', scriptId);

      if (error) {
        console.error('Error deleting script:', error);
        alert('Failed to delete script: ' + error.message);
        return;
      }

      router.push('/');
      router.refresh();

    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Link
        href={`/scripts/${scriptId}/edit`}
        className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
      >
        Edit Script
      </Link>

      <button
        onClick={() => setShowDeleteDialog(true)}
        className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
      >
        Delete
      </button>

      <DeleteConfirmDialog
        isOpen={showDeleteDialog}
        scriptTitle={scriptTitle}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteDialog(false)}
        isDeleting={isDeleting}
      />
    </>
  );
}

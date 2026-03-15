/**
 * components/ScriptForm.tsx
 *
 * A shared form component used on both the Create Script page and the Edit Script page.
 *
 * Props:
 *   initialValues — (optional) pre-filled data when editing an existing script
 *   onSubmit      — async function called with the form data when the user saves
 *   isSubmitting  — true while the save request is in progress (disables the submit button)
 *   submitLabel   — the label for the submit button (e.g. "Save Script", "Update Script")
 *
 * Form fields:
 *   - Title (required text input)
 *   - Script Type (required dropdown)
 *   - Script (large textarea for the code)
 *   - Task (what specific task this script performs)
 *   - Purpose (broader description of what the script does)
 *   - Note (extra information)
 *   - Tags (comma-separated text, converted to/from string[] array)
 *
 * Tag handling:
 *   The database stores tags as an array (e.g. ["auth", "users"]).
 *   The form shows them as a comma-separated string (e.g. "auth, users").
 *   We convert between formats on load and on submit.
 *
 * This is a Client Component because it manages form state with useState
 * and handles user input events.
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SCRIPT_TYPES } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { ScriptType, CreateScriptInput, Folder } from '@/types/script';

/** Sentinel value used in the folder <select> to trigger inline folder creation */
const CREATE_NEW_FOLDER_SENTINEL = '__CREATE_NEW__';

interface ScriptFormProps {
  initialValues?: {
    title: string;
    script_type: ScriptType;
    full_script: string;
    purpose: string;
    note: string;
    tags: string[];
    folder_id?: string | null;
  };
  onSubmit: (data: CreateScriptInput) => Promise<void>;
  isSubmitting: boolean;
  submitLabel?: string;
  /** Optional list of folders for the folder assignment dropdown */
  availableFolders?: Folder[];
  /** Called after a new folder is created inline, so parent can update its state */
  onFolderCreated?: (folder: Folder) => void;
}

export default function ScriptForm({
  initialValues,
  onSubmit,
  isSubmitting,
  submitLabel = 'Save Script',
  availableFolders,
  onFolderCreated,
}: ScriptFormProps) {
  const router = useRouter();

  // Form field state — each field has its own state variable
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [scriptType, setScriptType] = useState<ScriptType>(
    initialValues?.script_type ?? 'T-SQL'
  );
  const [fullScript, setFullScript] = useState(initialValues?.full_script ?? '');
  const [purpose, setPurpose] = useState(initialValues?.purpose ?? '');
  const [note, setNote] = useState(initialValues?.note ?? '');

  // Tags are stored as array in DB but displayed as comma-separated string in the form
  // Convert array to string when loading: ["auth", "users"] → "auth, users"
  const [tagsInput, setTagsInput] = useState(
    initialValues?.tags ? initialValues.tags.join(', ') : ''
  );

  // Folder assignment — only used when availableFolders is provided
  const [folderId, setFolderId] = useState<string | null>(
    initialValues?.folder_id ?? null
  );

  // localFolders mirrors availableFolders but grows when user creates a folder inline
  const [localFolders, setLocalFolders] = useState<Folder[]>(availableFolders ?? []);

  // Keep localFolders in sync when the parent updates availableFolders
  useEffect(() => {
    setLocalFolders(availableFolders ?? []);
  }, [availableFolders]);

  // Inline folder creation state
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderError, setNewFolderError] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  function handleFolderSelectChange(value: string) {
    if (value === CREATE_NEW_FOLDER_SENTINEL) {
      setShowNewFolderInput(true);
      // Don't change folderId yet — only update after creation succeeds
    } else {
      setFolderId(value || null);
    }
  }

  async function handleCreateFolder() {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;

    setNewFolderError('');

    // Client-side duplicate check (case-insensitive)
    if (localFolders.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewFolderError('A folder with this name already exists.');
      return;
    }

    setIsCreatingFolder(true);

    const { data: { user } } = await supabase.auth.getUser();
    const userEmail = user?.email ?? 'local_user';

    const { data, error } = await supabase
      .from('folders')
      .insert({ name: trimmed, created_by: userEmail, parent_id: null })
      .select('*')
      .single();

    setIsCreatingFolder(false);

    if (error || !data) {
      setNewFolderError('Failed to create folder. Please try again.');
      return;
    }

    const newFolder = data as Folder;
    setLocalFolders((prev) => [...prev, newFolder].sort((a, b) => a.name.localeCompare(b.name)));
    setFolderId(newFolder.id);
    onFolderCreated?.(newFolder);
    setShowNewFolderInput(false);
    setNewFolderName('');
  }

  function handleCancelNewFolder() {
    setShowNewFolderInput(false);
    setNewFolderName('');
    setNewFolderError('');
  }

  function handleNewFolderKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); handleCreateFolder(); }
    if (e.key === 'Escape') handleCancelNewFolder();
  }

  // Track validation error for the required title field
  const [titleError, setTitleError] = useState('');

  // handleSubmit is called when the user clicks the Save button
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); // Prevent the browser from doing a full page reload

    // Validate required fields
    if (!title.trim()) {
      setTitleError('Title is required.');
      return;
    }
    setTitleError('');

    // Convert the tags input string to an array
    // "auth, users, admin" → ["auth", "users", "admin"]
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())    // remove extra spaces
      .filter(Boolean);         // remove empty strings (e.g. from trailing commas)

    // Call the parent's onSubmit with the form data
    await onSubmit({
      title: title.trim(),
      script_type: scriptType,
      full_script: fullScript || undefined,
      purpose: purpose.trim() || undefined,
      note: note.trim() || undefined,
      tags,
      folder_id: folderId,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="space-y-6">

        {/* ── Title ── */}
        <div>
          <label htmlFor="title" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setTitleError(''); }}
            placeholder="e.g. Get all active users"
            className={`w-full px-4 py-3 border rounded-2xl text-sm focus:outline-none focus:ring-2 transition-all
              ${titleError
                ? 'border-rose-400 bg-rose-50/80 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-200 dark:border-slate-600 bg-white/90 dark:bg-slate-700/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 backdrop-blur-sm focus:border-violet-500 focus:ring-violet-500/20 focus:shadow-lg focus:shadow-violet-500/10'
              }`}
            required
          />
          {titleError && (
            <p className="mt-2 text-xs font-medium text-rose-600 flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 001 1h5a1 1 0 001-1V6a1 1 0 00-1-1H9a1 1 0 00-1 1z" clipRule="evenodd" />
              </svg>
              {titleError}
            </p>
          )}
        </div>

        {/* ── Script Type ── */}
        <div>
          <label htmlFor="scriptType" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Script Type <span className="text-rose-500">*</span>
          </label>
          <select
            id="scriptType"
            value={scriptType}
            onChange={(e) => setScriptType(e.target.value as ScriptType)}
            className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 bg-white/90 dark:bg-slate-700/60 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 backdrop-blur-sm transition-all cursor-pointer appearance-none"
            required
          >
            {SCRIPT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {/* ── Script Content ── */}
        <div>
          <label htmlFor="fullScript" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Script
          </label>
          <textarea
            id="fullScript"
            value={fullScript}
            onChange={(e) => setFullScript(e.target.value)}
            placeholder="Paste your script here..."
            rows={12}
            className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 bg-slate-900/5 dark:bg-slate-900/50 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y transition-all"
          // font-mono makes the textarea use a monospace font, better for code
          />
        </div>

        {/* ── Purpose ── */}
        <div>
          <label htmlFor="purpose" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Purpose
          </label>
          <input
            id="purpose"
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="What does this script do?"
            className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 bg-white/90 dark:bg-slate-700/60 placeholder:text-slate-400 dark:placeholder:text-slate-500 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all"
          />
        </div>

        {/* ── Note ── */}
        <div>
          <label htmlFor="note" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Note
          </label>
          <textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Any extra information, prerequisites, or caveats..."
            rows={3}
            className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 bg-white/90 dark:bg-slate-700/60 placeholder:text-slate-400 dark:placeholder:text-slate-500 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 resize-y transition-all"
          />
        </div>

        {/* ── Folder (shown whenever availableFolders is provided, even if empty) ── */}
        {availableFolders !== undefined && (
          <div>
            <label htmlFor="folder" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
              Folder
            </label>
            <select
              id="folder"
              value={showNewFolderInput ? CREATE_NEW_FOLDER_SENTINEL : (folderId ?? '')}
              onChange={(e) => handleFolderSelectChange(e.target.value)}
              className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 bg-white/90 dark:bg-slate-700/60 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all cursor-pointer appearance-none"
            >
              <option value="">— None (Unfiled) —</option>
              {localFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option disabled>──────────────</option>
              <option value={CREATE_NEW_FOLDER_SENTINEL}>+ Create new folder…</option>
            </select>

            {/* Inline folder creation input */}
            {showNewFolderInput && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={handleNewFolderKeyDown}
                  placeholder="New folder name…"
                  disabled={isCreatingFolder}
                  className="flex-1 px-3 py-2 border border-violet-400 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim() || isCreatingFolder}
                  className="px-3 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl disabled:opacity-40 transition-colors"
                  title="Create folder"
                >
                  {isCreatingFolder ? (
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : '✓'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelNewFolder}
                  disabled={isCreatingFolder}
                  className="px-3 py-2 text-sm text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors disabled:opacity-40"
                  title="Cancel"
                >✗</button>
              </div>
            )}

            {newFolderError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{newFolderError}</p>
            )}
          </div>
        )}

        {/* ── Tags ── */}
        <div>
          <label htmlFor="tags" className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
            Tags
            <span className="text-slate-400 font-normal ml-1">(comma-separated)</span>
          </label>
          <input
            id="tags"
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. auth, users, admin, dba"
            className="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 rounded-2xl text-sm text-slate-900 dark:text-slate-100 bg-white/90 dark:bg-slate-700/60 placeholder:text-slate-400 dark:placeholder:text-slate-500 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 transition-all"
          />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Separate multiple tags with commas.</p>
        </div>

        {/* ── Action buttons ── */}
        <div className="flex justify-end gap-3 pt-5">
          {/* Cancel — goes back to the previous page */}
          <button
            type="button"
            onClick={() => router.back()}
            disabled={isSubmitting}
            className="px-6 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-2xl transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-7 py-3 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 rounded-2xl shadow-lg shadow-violet-500/30 hover:shadow-xl hover:shadow-violet-500/40 active:scale-[0.97] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Saving...</span>
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>

      </div>
    </form>
  );
}

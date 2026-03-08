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

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SCRIPT_TYPES } from '@/lib/constants';
import type { ScriptType, CreateScriptInput } from '@/types/script';

interface ScriptFormProps {
  initialValues?: {
    title: string;
    script_type: ScriptType;
    full_script: string;
    task: string;
    purpose: string;
    note: string;
    tags: string[];
  };
  onSubmit: (data: CreateScriptInput) => Promise<void>;
  isSubmitting: boolean;
  submitLabel?: string;
}

export default function ScriptForm({
  initialValues,
  onSubmit,
  isSubmitting,
  submitLabel = 'Save Script',
}: ScriptFormProps) {
  const router = useRouter();

  // Form field state — each field has its own state variable
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [scriptType, setScriptType] = useState<ScriptType>(
    initialValues?.script_type ?? 'T-SQL'
  );
  const [fullScript, setFullScript] = useState(initialValues?.full_script ?? '');
  const [task, setTask] = useState(initialValues?.task ?? '');
  const [purpose, setPurpose] = useState(initialValues?.purpose ?? '');
  const [note, setNote] = useState(initialValues?.note ?? '');

  // Tags are stored as array in DB but displayed as comma-separated string in the form
  // Convert array to string when loading: ["auth", "users"] → "auth, users"
  const [tagsInput, setTagsInput] = useState(
    initialValues?.tags ? initialValues.tags.join(', ') : ''
  );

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
      task: task.trim() || undefined,
      purpose: purpose.trim() || undefined,
      note: note.trim() || undefined,
      tags,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="space-y-5">

        {/* ── Title ── */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-slate-700 mb-2">
            Title <span className="text-red-500">*</span>
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setTitleError(''); }}
            placeholder="e.g. Get all active users"
            className={`w-full px-4 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all
              ${titleError ? 'border-red-400 bg-red-50 focus:border-red-500' : 'border-slate-300 focus:border-indigo-500'}`}
            required
          />
          {titleError && (
            <p className="mt-1 text-xs text-red-600">{titleError}</p>
          )}
        </div>

        {/* ── Script Type ── */}
        <div>
          <label htmlFor="scriptType" className="block text-sm font-medium text-slate-700 mb-2">
            Script Type <span className="text-red-500">*</span>
          </label>
          <select
            id="scriptType"
            value={scriptType}
            onChange={(e) => setScriptType(e.target.value as ScriptType)}
            className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white transition-all"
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
          <label htmlFor="fullScript" className="block text-sm font-medium text-slate-700 mb-2">
            Script
          </label>
          <textarea
            id="fullScript"
            value={fullScript}
            onChange={(e) => setFullScript(e.target.value)}
            placeholder="Paste your script here..."
            rows={12}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y transition-all"
          // font-mono makes the textarea use a monospace font, better for code
          />
        </div>

        {/* ── Task ── */}
        <div>
          <label htmlFor="task" className="block text-sm font-medium text-slate-700 mb-2">
            Task
          </label>
          <input
            id="task"
            type="text"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="e.g. Audit logins, Generate report, Backup database"
            className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        {/* ── Purpose ── */}
        <div>
          <label htmlFor="purpose" className="block text-sm font-medium text-slate-700 mb-2">
            Purpose
          </label>
          <input
            id="purpose"
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="What does this script do?"
            className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        {/* ── Note ── */}
        <div>
          <label htmlFor="note" className="block text-sm font-medium text-slate-700 mb-2">
            Note
          </label>
          <textarea
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Any extra information, prerequisites, or caveats..."
            rows={3}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y transition-all"
          />
        </div>

        {/* ── Tags ── */}
        <div>
          <label htmlFor="tags" className="block text-sm font-medium text-slate-700 mb-2">
            Tags
            <span className="text-slate-400 font-normal ml-1">(comma-separated)</span>
          </label>
          <input
            id="tags"
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g. auth, users, admin, dba"
            className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
          <p className="mt-1.5 text-xs text-slate-500">Separate multiple tags with commas.</p>
        </div>

        {/* ── Action buttons ── */}
        <div className="flex justify-end gap-3 pt-4">
          {/* Cancel — goes back to the previous page */}
          <button
            type="button"
            onClick={() => router.back()}
            disabled={isSubmitting}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm hover:shadow active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Saving...' : submitLabel}
          </button>
        </div>

      </div>
    </form>
  );
}

/**
 * components/FileImportQueue.tsx
 *
 * A modal overlay that walks the user through importing one or more dropped files.
 *
 * How it works (single-file flow):
 *   1. The parent (ScriptList) provides a list of DroppedFile objects.
 *   2. This component shows a modal with the ScriptForm pre-filled for the
 *      first file in the queue.
 *   3. The user can edit the pre-filled fields, then click "Save & Next"
 *      to insert the script into Supabase and advance to the next file.
 *   4. The user can click "Skip" to skip a file without saving it.
 *   5. When all files are processed, onComplete() is called to close the modal.
 *
 * How it works (Accept All flow — feature 7-8):
 *   1. When the queue has 2+ files, an "Accept All (N)" button appears in the header.
 *   2. Clicking it bulk-saves every file using its auto-detected values (title,
 *      script_type, content) and the pre-assigned folder tag.
 *   3. A progress panel replaces the form area while saving runs.
 *   4. On full success the modal auto-closes after 1.5 s.
 *   5. On partial/full failure a summary with failed filenames is shown.
 *
 * Duplicate detection (feature 7-13):
 *   Before saving any script, the component checks whether a script with the same
 *   title (case-insensitive) already exists in the same folder.
 *   - Single-file flow: an inline prompt replaces the footer, letting the user
 *     choose to Overwrite (update existing) or Skip (keep existing).
 *   - Accept All flow: the bulk loop pauses and shows an overlay prompt.
 *     An "Apply to all" checkbox lets the user apply one choice to all
 *     remaining duplicates in the batch without further prompting.
 *
 * Props:
 *   queue                  — the list of files to import (at least one)
 *   onComplete             — called after the user saves or skips every file
 *   preAssignedFolderId    — UUID of the virtual folder for OS folder drops
 *   preAssignedFolderName  — display name of that folder (shown in banner)
 */

'use client';

import { useState, useRef, useEffect } from 'react';
import ScriptForm from '@/components/ScriptForm';
import { supabase } from '@/lib/supabase';
import type { DroppedFile } from '@/types/script';
import type { CreateScriptInput } from '@/types/script';

// ── Types ─────────────────────────────────────────────────────────────────────

/** The two choices a user can make when a duplicate is detected. */
type DuplicateChoice = 'overwrite' | 'skip';

/** Minimal record returned by the duplicate-check query. */
interface DuplicateRecord {
  id:         string;
  title:      string;
  version_no: number;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface FileImportQueueProps {
  /** The ordered list of files the user dropped — must have at least one entry */
  queue: DroppedFile[];

  /** Called when the user finishes processing all files (save or skip each one) */
  onComplete: () => void;

  /**
   * UUID of the virtual folder to assign to every script saved from this queue.
   * Only set when the queue originated from an OS folder drop (feature 7-3).
   * Undefined for individual file drops (feature 7-1).
   */
  preAssignedFolderId?: string;

  /**
   * Display name of the pre-assigned folder, shown in the modal header.
   * Only set alongside preAssignedFolderId.
   */
  preAssignedFolderName?: string;
}

// ── BulkDuplicatePrompt (inline component) ────────────────────────────────────

/**
 * Overlay shown during Accept All when a duplicate is encountered.
 * Floats over the progress bar and waits for the user's decision.
 */
function BulkDuplicatePrompt({
  title,
  versionNo,
  onDecide,
}: {
  title:     string;
  versionNo: number;
  onDecide:  (choice: DuplicateChoice, applyToAll: boolean) => void;
}) {
  const [applyToAll, setApplyToAll] = useState(false);

  return (
    // Semi-transparent overlay on top of the progress panel
    <div className="absolute inset-0 flex items-center justify-center bg-white/90 backdrop-blur-sm rounded-b-2xl z-10 p-6">
      <div className="w-full max-w-md space-y-4 text-center">
        <p className="text-sm font-bold text-amber-700">
          ⚠️ Duplicate found
        </p>
        <p className="text-sm text-slate-700">
          &ldquo;{title}&rdquo; already exists in this folder (v{versionNo}).
          What would you like to do?
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => onDecide('overwrite', applyToAll)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 rounded-xl transition-colors shadow-md shadow-amber-500/20"
          >
            Overwrite
          </button>
          <button
            type="button"
            onClick={() => onDecide('skip', applyToAll)}
            className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Skip
          </button>
        </div>
        {/* "Apply to all" checkbox — applies the same choice to remaining duplicates */}
        <label className="flex items-center justify-center gap-2 text-sm text-slate-500 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={applyToAll}
            onChange={(e) => setApplyToAll(e.target.checked)}
            className="rounded"
          />
          Apply this choice to all remaining duplicates
        </label>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function FileImportQueue({
  queue,
  onComplete,
  preAssignedFolderId,
  preAssignedFolderName,
}: FileImportQueueProps) {

  // ── Auth: fetch the current user once at mount ─────────────────────────────
  //
  // We store the user's id and email in a ref (not state) so we never trigger
  // a re-render and can safely read the values inside async helper functions
  // without stale-closure issues.
  //
  // user_id → used in the DB insert for RLS (Row Level Security).
  // email   → used as created_by / updated_by display value.
  const userRef = useRef<{ id: string; email: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        userRef.current = { id: user.id, email: user.email ?? 'unknown' };
      }
    });
  }, []);

  // ── Single-file flow state ─────────────────────────────────────────────────

  // Which file in the queue we are currently showing (0-based index)
  const [currentIndex, setCurrentIndex] = useState(0);

  // True while the Supabase insert/update request is running — disables buttons
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Holds an error message if the save request fails (non-blocking — user can retry)
  const [saveError, setSaveError] = useState<string | null>(null);

  // ── Duplicate-detection state (feature 7-13) ───────────────────────────────

  // Single-file flow: holds the conflicting script while the user decides.
  // null = no conflict pending.
  const [duplicateFound, setDuplicateFound] = useState<DuplicateRecord | null>(null);

  // Bulk flow: standing choice applied to all remaining duplicates after
  // the user checks "Apply to all". null = no standing choice yet.
  const [bulkDuplicateChoice, setBulkDuplicateChoice] = useState<DuplicateChoice | null>(null);

  // useRef mirror of bulkDuplicateChoice so the async handleAcceptAll loop
  // always reads the latest value without stale closure issues.
  const bulkDuplicateChoiceRef = useRef<DuplicateChoice | null>(null);

  // Bulk flow: the duplicate currently awaiting the user's decision.
  // The resolveWith function resumes the paused handleAcceptAll loop.
  const [bulkPendingDuplicate, setBulkPendingDuplicate] = useState<{
    id:          string;
    title:       string;
    version_no:  number;
    resolveWith: (choice: DuplicateChoice) => void;
  } | null>(null);

  // ── Bulk-save state (Accept All — feature 7-8) ─────────────────────────────

  // True while the Accept All loop is running
  const [isBulkSaving,  setIsBulkSaving]  = useState(false);
  // How many files have been attempted so far (success or fail)
  const [bulkProgress,  setBulkProgress]  = useState(0);
  // Original filenames that failed to save
  const [bulkErrors,    setBulkErrors]    = useState<string[]>([]);
  // True once the Accept All loop has finished
  const [bulkDone,      setBulkDone]      = useState(false);

  // ── Derived values ─────────────────────────────────────────────────────────

  const currentFile  = queue[currentIndex];
  const totalFiles   = queue.length;
  const isLastFile   = currentIndex === totalFiles - 1;

  // ── Duplicate check helper ─────────────────────────────────────────────────

  /**
   * Queries Supabase for an existing non-deleted script whose title matches
   * (case-insensitive) the given title in the same folder.
   * Returns the conflicting record, or null if no duplicate exists.
   */
  async function checkDuplicate(
    title:    string,
    folderId: string | null | undefined,
  ): Promise<DuplicateRecord | null> {
    const { data } = await supabase
      .from('scripts')
      .select('id, title, version_no')
      .eq('is_deleted', false)
      .ilike('title', title)             // case-insensitive match
      .eq('folder_id', folderId ?? null) // null matches Unfiled scripts
      .maybeSingle();
    return data ?? null;
  }

  // ── Insert helper (shared by single-file and bulk flows) ──────────────────

  /**
   * Inserts one new script into Supabase.
   * Returns null on success, or an error message string on failure.
   */
  async function saveScript(data: {
    title:       string;
    script_type: string;
    full_script: string | null;
    tags:        string[];
    folder_id?:  string | null;
    task?:       string | null;
    purpose?:    string | null;
    note?:       string | null;
  }): Promise<string | null> {
    try {
      const { error } = await supabase.from('scripts').insert({
        title:       data.title,
        script_type: data.script_type,
        full_script: data.full_script ?? null,
        task:        data.task    ?? null,
        purpose:     data.purpose ?? null,
        note:        data.note    ?? null,
        tags:        data.tags,
        // Pre-assigned folder (from OS folder drop) takes priority;
        // otherwise use whatever the user set in the form, or null (Unfiled).
        folder_id:   preAssignedFolderId ?? data.folder_id ?? null,
        // RLS: user_id ties this script to the authenticated user so they
        // can see it and no one else can (unless they are admin).
        user_id:     userRef.current?.id    ?? null,
        created_by:  userRef.current?.email ?? 'unknown',
        updated_by:  userRef.current?.email ?? 'unknown',
        version_no:  1,
      });
      if (error) throw error;
      return null; // success
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Unknown error';
    }
  }

  // ── Overwrite helper ───────────────────────────────────────────────────────

  /**
   * Updates an existing script record with new content and increments its version.
   * Returns null on success, or an error message string on failure.
   */
  async function overwriteScript(
    existingId:        string,
    existingVersionNo: number,
    data: {
      full_script: string | null;
      script_type: string;
    },
  ): Promise<string | null> {
    try {
      const { error } = await supabase
        .from('scripts')
        .update({
          full_script: data.full_script,
          script_type: data.script_type,
          updated_by:  userRef.current?.email ?? 'unknown',
          version_no:  existingVersionNo + 1,
        })
        .eq('id', existingId);
      if (error) throw error;
      return null; // success
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Unknown error';
    }
  }

  // ── Save handler (single-file flow) ───────────────────────────────────────

  /**
   * Called by ScriptForm when the user clicks the save button.
   * Checks for a duplicate first. If one is found, shows the inline prompt
   * instead of saving. Otherwise delegates to saveScript() and advances.
   */
  async function handleSave(data: CreateScriptInput) {
    setIsSubmitting(true);
    setSaveError(null);

    // Determine the effective folder_id (pre-assigned folder takes priority)
    const effectiveFolderId = preAssignedFolderId ?? data.folder_id ?? null;

    // Check for a duplicate before inserting
    const existing = await checkDuplicate(data.title, effectiveFolderId);

    if (existing) {
      // Pause and show the inline duplicate prompt — do NOT save yet
      setDuplicateFound(existing);
      setIsSubmitting(false);
      return;
    }

    // No duplicate — proceed with the normal insert
    const errMsg = await saveScript({
      title:       data.title,
      script_type: data.script_type,
      full_script: data.full_script ?? null,
      tags:        data.tags ?? [],
      folder_id:   data.folder_id ?? null,
      task:        data.task    ?? null,
      purpose:     data.purpose ?? null,
      note:        data.note    ?? null,
    });

    if (errMsg) {
      setSaveError(`Could not save "${currentFile.filename}": ${errMsg}`);
    } else {
      advance();
    }

    setIsSubmitting(false);
  }

  // ── Duplicate prompt handlers (single-file flow) ───────────────────────────

  /**
   * User chose "Overwrite" in the single-file duplicate prompt.
   * Updates the existing script and advances to the next file.
   */
  async function handleOverwrite() {
    if (!duplicateFound) return;
    setIsSubmitting(true);

    const errMsg = await overwriteScript(
      duplicateFound.id,
      duplicateFound.version_no,
      {
        full_script: currentFile.content,
        script_type: currentFile.detectedType,
      },
    );

    if (errMsg) {
      setSaveError(`Could not overwrite "${currentFile.filename}": ${errMsg}`);
    } else {
      setDuplicateFound(null);
      advance();
    }

    setIsSubmitting(false);
  }

  /**
   * User chose "Skip" in the single-file duplicate prompt.
   * Leaves the existing script untouched and advances to the next file.
   */
  function handleSkipDuplicate() {
    setDuplicateFound(null);
    advance();
  }

  // ── Skip handler (no duplicate — user skips the whole file) ───────────────

  function handleSkip() {
    setSaveError(null);
    advance();
  }

  // ── advance ────────────────────────────────────────────────────────────────

  // Move to the next file in the queue, or call onComplete if we're done.
  function advance() {
    if (isLastFile) {
      onComplete();
    } else {
      setCurrentIndex((i) => i + 1);
      setSaveError(null);
    }
  }

  // ── Bulk duplicate choice handler ──────────────────────────────────────────

  /**
   * Called when the user clicks Overwrite or Skip in the BulkDuplicatePrompt.
   * If applyToAll is true, stores the choice in the ref so the loop uses it
   * for all subsequent duplicates without prompting again.
   * Resolves the pending promise to resume the handleAcceptAll loop.
   */
  function applyBulkChoice(choice: DuplicateChoice, applyToAll: boolean) {
    if (applyToAll) {
      bulkDuplicateChoiceRef.current = choice;
      setBulkDuplicateChoice(choice);
    }
    // Resolve the promise that the handleAcceptAll loop is awaiting
    bulkPendingDuplicate?.resolveWith(choice);
  }

  // ── Accept All handler (bulk-save — feature 7-8, extended by 7-13) ─────────

  /**
   * Saves every file in the queue using auto-detected values, sequentially.
   * Each file is checked for duplicates before inserting.
   * If a duplicate is found, the loop pauses and waits for the user's decision
   * (unless a standing choice from "Apply to all" is already set).
   */
  async function handleAcceptAll() {
    setIsBulkSaving(true);
    setBulkProgress(0);
    setBulkErrors([]);
    setBulkDone(false);
    // Reset standing choice for this new batch
    setBulkDuplicateChoice(null);
    bulkDuplicateChoiceRef.current = null;

    const errors: string[] = [];

    for (const file of queue) {
      // Apply the same folder-name tag that the single-file flow uses (feature 7-7)
      const folderTag = preAssignedFolderName
        ? [preAssignedFolderName.trim().toLowerCase()]
        : [];

      const effectiveFolderId = preAssignedFolderId ?? null;

      // Check for a duplicate before inserting
      const existing = await checkDuplicate(file.suggestedTitle, effectiveFolderId);

      if (existing) {
        // Determine which choice to apply
        let choice: DuplicateChoice;

        if (bulkDuplicateChoiceRef.current !== null) {
          // A standing choice was set via "Apply to all" — use it silently
          choice = bulkDuplicateChoiceRef.current;
        } else {
          // Pause the loop and wait for the user to decide
          choice = await new Promise<DuplicateChoice>((resolve) => {
            setBulkPendingDuplicate({
              id:          existing.id,
              title:       existing.title,
              version_no:  existing.version_no,
              resolveWith: resolve,
            });
          });
          // Clear the prompt overlay now that the user has decided
          setBulkPendingDuplicate(null);
        }

        if (choice === 'overwrite') {
          const errMsg = await overwriteScript(existing.id, existing.version_no, {
            full_script: file.content,
            script_type: file.detectedType,
          });
          if (errMsg) errors.push(file.filename);
        }
        // choice === 'skip': do nothing, fall through to progress increment

      } else {
        // No duplicate — normal insert
        const errMsg = await saveScript({
          title:       file.suggestedTitle,
          script_type: file.detectedType,
          full_script: file.content,
          tags:        folderTag,
          // task, purpose, note left null — user can fill them in later via Edit
        });
        if (errMsg) errors.push(file.filename);
      }

      // Increment counter regardless of outcome so the progress bar always moves
      setBulkProgress((prev) => prev + 1);
    }

    setBulkErrors(errors);
    setBulkDone(true);

    // Auto-close after 1.5 s only when every file was saved/skipped successfully
    if (errors.length === 0) {
      setTimeout(() => onComplete(), 1500);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    // ── Full-screen backdrop ────────────────────────────────────────────────
    // The semi-transparent black overlay sits behind the modal panel.
    // z-50 puts this above everything else on the page (DropZone is z-40).
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">

      {/* ── Modal panel ──────────────────────────────────────────────────── */}
      <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl shadow-violet-500/10 w-full max-w-4xl max-h-[90vh] flex flex-col border border-violet-100/20">

        {/* ── Modal header ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-violet-100/40 flex-shrink-0 bg-gradient-to-r from-violet-50/30 to-white">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-violet-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 16v1a3 3 0 003-3h10a3 3 0 003 3v1a1 1 0 001-1H4a2 2 0 01-2-2v7a2 2 0 012 2v2a1 1 0 001-1h10a2 2 0 012-2v-2a1 1 0 001-1h-3a2 2 0 01-2-2V8a2 2 0 012-2h4a2 2 0 012-2z" />
              </svg>
              Import Script
            </h2>
            {/* Show "File X of Y" only when there are multiple files */}
            {totalFiles > 1 && !isBulkSaving && !bulkDone && (
              <p className="text-sm font-medium text-slate-500 mt-0.5 bg-slate-100 px-2.5 py-1 rounded-full">
                File {currentIndex + 1} of {totalFiles}
              </p>
            )}
          </div>

          {/* Right side of header: step dots + Accept All button */}
          <div className="flex items-center gap-3">

            {/* Step dots — only visible in single-file mode with multiple files */}
            {totalFiles > 1 && !isBulkSaving && !bulkDone && (
              <div className="flex items-center gap-1.5">
                {queue.map((_, i) => (
                  <span
                    key={i}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      i < currentIndex
                        ? 'bg-violet-300'        // already processed
                        : i === currentIndex
                        ? 'bg-violet-600 shadow-md shadow-violet-500/30'        // current file
                        : 'bg-slate-200'         // not yet reached
                    }`}
                  />
                ))}
              </div>
            )}

            {/*
              Accept All button — only shown when:
                - there are 2+ files in the queue
                - the user has not yet manually stepped through any files
                - bulk-save has not started or finished yet
            */}
            {totalFiles > 1 && currentIndex === 0 && !isBulkSaving && !bulkDone && (
              <button
                type="button"
                onClick={handleAcceptAll}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 rounded-xl transition-colors disabled:opacity-50 shadow-md shadow-violet-500/20"
              >
                Accept All ({totalFiles})
              </button>
            )}

          </div>
        </div>

        {/* ── Folder banner (only shown for OS folder drops) ──────────────────
            When all files in this queue belong to the same virtual folder,
            show a read-only indicator so the user knows where they will be saved. */}
        {preAssignedFolderName && (
          <div className="px-6 py-2.5 bg-violet-50 border-b border-violet-200 flex items-center gap-2 flex-shrink-0">
            <span className="text-violet-600 text-sm">📁</span>
            <p className="text-sm text-violet-900">
              Saving to folder:{' '}
              <span className="font-semibold">{preAssignedFolderName}</span>
            </p>
          </div>
        )}

        {/* ── Bulk-save progress / completion panel (feature 7-8 + 7-13) ─────
            Replaces the form area while Accept All is running or has finished.
            The BulkDuplicatePrompt overlay appears on top of this panel
            whenever the loop pauses for a duplicate decision. */}
        {(isBulkSaving || bulkDone) ? (
          <div className="relative flex-1 flex flex-col items-center justify-center px-6 py-10 gap-4">

            {/* Duplicate prompt overlay — rendered on top of progress bar */}
            {bulkPendingDuplicate && (
              <BulkDuplicatePrompt
                title={bulkPendingDuplicate.title}
                versionNo={bulkPendingDuplicate.version_no}
                onDecide={applyBulkChoice}
              />
            )}

            {!bulkDone ? (
              /* ── In-progress state ── */
              <>
                <p className="text-sm font-medium text-slate-700">
                  Saving scripts… {bulkProgress} / {totalFiles}
                </p>
                {/* Animated progress bar */}
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-violet-500 to-purple-600 h-2.5 rounded-full transition-all duration-300 shadow-md"
                    style={{ width: `${(bulkProgress / totalFiles) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400">Please wait…</p>
              </>

            ) : bulkErrors.length === 0 ? (
              /* ── All saved successfully ── */
              <>
                <span className="text-4xl">✅</span>
                <p className="text-base font-bold text-slate-800">
                  {totalFiles} script{totalFiles !== 1 ? 's' : ''} imported successfully
                </p>
                <p className="text-xs text-slate-400">Closing…</p>
              </>

            ) : (
              /* ── Partial or total failure ── */
              <>
                <span className="text-4xl">
                  {bulkErrors.length === totalFiles ? '❌' : '⚠️'}
                </span>
                <p className="text-base font-bold text-slate-800">
                  {bulkErrors.length === totalFiles
                    ? 'Import failed — no scripts were saved'
                    : `${totalFiles - bulkErrors.length} saved, ${bulkErrors.length} failed`}
                </p>
                {/* List of filenames that failed */}
                <ul className="text-xs text-red-600 list-disc list-inside space-y-0.5 max-h-32 overflow-y-auto w-full">
                  {bulkErrors.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={onComplete}
                  className="mt-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 rounded-xl transition-colors shadow-md shadow-violet-500/20"
                >
                  Close
                </button>
              </>
            )}

          </div>

        ) : (
          /* ── Normal single-file flow ─────────────────────────────────────── */
          <>
            {/* ── File info strip ───────────────────────────────────────────────
                Shows the original filename and the auto-detected script type. */}
            <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/60 flex-shrink-0">
              <p className="text-sm text-slate-600">
                <span className="font-semibold text-slate-800">{currentFile.filename}</span>
                <span className="mx-2 text-slate-300">·</span>
                Detected type:{' '}
                <span className="font-semibold text-violet-700">{currentFile.detectedType}</span>
                <span className="text-slate-400 ml-1">(you can change this below)</span>
              </p>
            </div>

            {/* ── Scrollable form area ─────────────────────────────────────────
                overflow-y-auto lets the form scroll independently of the header
                and footer, so buttons are always visible even on small screens. */}
            <div className="overflow-y-auto flex-1 px-6 py-5">
              {/*
                Re-use the existing ScriptForm component with initialValues pre-filled
                from the dropped file. The key prop forces React to fully unmount and
                re-mount ScriptForm when currentIndex changes, resetting all its
                internal state to the new file's values.
              */}
              <ScriptForm
                key={currentIndex}
                initialValues={{
                  title:       currentFile.suggestedTitle,
                  script_type: currentFile.detectedType,
                  full_script: currentFile.content,
                  task:        '',
                  purpose:     '',
                  note:        '',
                  // Pre-fill the folder name as a tag so scripts are searchable by
                  // their source folder even when no folder filter is active.
                  tags: preAssignedFolderName
                    ? [preAssignedFolderName.trim().toLowerCase()]
                    : [],
                }}
                onSubmit={handleSave}
                isSubmitting={isSubmitting}
                submitLabel={isLastFile ? 'Save & Import' : 'Save & Next'}
              />
            </div>

            {/* ── Footer: duplicate prompt OR error + skip button ─────────────
                When a duplicate is detected (duplicateFound !== null), the
                normal error/skip area is replaced by the Overwrite / Skip prompt.
                Once the user decides, the normal footer is restored. */}
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between flex-shrink-0">

              {duplicateFound ? (
                /* ── Inline duplicate prompt ── */
                <div className="w-full">
                  <p className="text-sm font-medium text-amber-700 mb-3">
                    ⚠️ &ldquo;{duplicateFound.title}&rdquo; already exists in this folder
                    (v{duplicateFound.version_no}). What would you like to do?
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={handleOverwrite}
                      disabled={isSubmitting}
                      className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors disabled:opacity-50"
                    >
                      Overwrite (save as v{duplicateFound.version_no + 1})
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipDuplicate}
                      disabled={isSubmitting}
                      className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
                    >
                      Skip (keep existing)
                    </button>
                  </div>
                </div>

              ) : (
                /* ── Normal footer (error message + Skip button) ── */
                <>
                  <div className="flex-1 mr-4">
                    {saveError && (
                      <p className="text-sm text-red-600">{saveError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSkip}
                    disabled={isSubmitting}
                    className="px-5 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {isLastFile ? 'Skip & Close' : 'Skip'}
                  </button>
                </>
              )}

            </div>
          </>
        )}

      </div>
    </div>
  );
}

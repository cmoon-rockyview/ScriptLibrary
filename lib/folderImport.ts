/**
 * lib/folderImport.ts
 *
 * Orchestrator for the OS folder drag-and-drop import feature (7-3).
 *
 * When a user drops an OS folder onto the application, this module:
 *   1. Checks if a virtual folder with the same name already exists in Supabase.
 *   2. If not found: creates a new virtual folder.
 *   3. Reads all script files inside the OS folder using folderReader.
 *   4. Parses each file into a DroppedFile with preAssignedFolderId set.
 *   5. Returns a FolderDropResult for the caller (ScriptList) to use.
 *
 * By separating this logic into its own module, the component (ScriptList)
 * stays lean and this logic is easy to test or extend independently.
 */

import { supabase } from '@/lib/supabase';
import { getScriptTypeFromFilename, getTitleFromFilename } from '@/lib/constants';
import { readFileAsText } from '@/lib/fileReader';
import { readFolderEntries } from '@/lib/folderReader';
import type { DroppedFile, Folder } from '@/types/script';


/**
 * FolderDropResult
 *
 * The data returned after processing a dropped OS folder.
 * The caller uses this to update the sidebar, open the import queue,
 * and show the confirmation banner.
 */
export interface FolderDropResult {
  /** The virtual folder that was matched (existing) or created (new) */
  folder: Folder;

  /** Script files parsed and ready for the FileImportQueue */
  files: DroppedFile[];

  /**
   * Names of files inside the OS folder that were skipped because they
   * could not be read (binary files, locked files, etc.).
   */
  skippedFilenames: string[];
}


/**
 * processFolderDrop
 *
 * Main entry point for handling an OS folder drop event.
 *
 * Steps:
 *   1. Match or create a virtual folder in Supabase using the OS folder's name.
 *   2. Read all child files from the OS folder entry.
 *   3. Parse readable files into DroppedFile objects with preAssignedFolderId.
 *   4. Return a FolderDropResult.
 *
 * Returns null if the Supabase folder operation fails (caller should show an error).
 *
 * @param dirEntry  FileSystemDirectoryEntry from webkitGetAsEntry()
 */
export async function processFolderDrop(
  dirEntry: FileSystemDirectoryEntry
): Promise<FolderDropResult | null> {
  const folderName = dirEntry.name;

  // Step 1: Find or create the matching virtual folder in Supabase
  const folder = await matchOrCreateFolder(folderName);
  if (!folder) {
    // Supabase error — return null so the caller can display a message
    return null;
  }

  // Step 2: Read the OS folder's direct child files
  const rawFiles = await readFolderEntries(dirEntry);

  // Step 3: Parse each file into a DroppedFile
  const files: DroppedFile[] = [];
  const skippedFilenames: string[] = [];

  for (const file of rawFiles) {
    // Try to read the file as text
    const content = await readFileAsText(file);

    if (content === null) {
      // Could not read — binary file, image, etc. — skip it
      skippedFilenames.push(file.name);
      continue;
    }

    files.push({
      filename:            file.name,
      suggestedTitle:      getTitleFromFilename(file.name),
      content,
      detectedType:        getScriptTypeFromFilename(file.name),
      preAssignedFolderId: folder.id,   // pre-assign to the matched/created folder
    });
  }

  return { folder, files, skippedFilenames };
}


// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * matchOrCreateFolder
 *
 * Checks whether a non-deleted virtual folder with the given name already
 * exists in Supabase. If yes, returns it. If no, inserts a new one.
 *
 * Returns null if any Supabase operation fails.
 *
 * The lookup is case-sensitive (Postgres TEXT equality).
 * The name is trimmed before comparison and insert.
 *
 * @param name  The OS folder name to match or create as a virtual folder
 */
async function matchOrCreateFolder(name: string): Promise<Folder | null> {
  const trimmedName = name.trim();

  // Try to find an existing active (non-deleted) folder with this name.
  // maybeSingle() returns null data (not an error) if no row is found.
  const { data: existing, error: findError } = await supabase
    .from('folders')
    .select('*')
    .eq('name', trimmedName)
    .eq('is_deleted', false)
    .maybeSingle();

  if (findError) return null;

  // Found — reuse the existing folder (no duplicate created)
  if (existing) return existing as Folder;

  // Not found — create a new virtual folder.
  // Fetch the current user to set user_id (RLS) and created_by (display email).
  const { data: { user } } = await supabase.auth.getUser();

  const { data: created, error: createError } = await supabase
    .from('folders')
    .insert({
      name:       trimmedName,
      user_id:    user?.id    ?? null,     // RLS: ties this folder to the creating user
      created_by: user?.email ?? 'unknown',
    })
    .select('*')
    .single();

  if (createError || !created) return null;

  return created as Folder;
}

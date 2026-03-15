/**
 * lib/folderReader.ts
 *
 * Utility for reading the direct children of an OS folder that the user
 * dragged onto the application.
 *
 * Uses the browser's FileSystem Access API (FileSystemDirectoryEntry and
 * FileSystemDirectoryReader) — no third-party library required.
 *
 * Important: this reads only DIRECT children of the dropped folder.
 * Sub-folders are ignored (no recursion) in the MVP.
 *
 * Browser compatibility:
 *   The webkitGetAsEntry API (and the types used here) is supported in all
 *   modern browsers: Chrome, Firefox, Edge, Safari. The "webkit" prefix is
 *   historical and no polyfill is needed.
 */


/**
 * readFolderEntries
 *
 * Reads all direct-child FILES from a FileSystemDirectoryEntry and returns
 * them as an array of native File objects.
 *
 * How FileSystemDirectoryReader works:
 *   - readEntries() returns results in batches (typically up to 100 per call).
 *   - When there are no more entries, it returns an empty array.
 *   - We loop until we get an empty batch to ensure we read all children.
 *
 * Sub-directories are filtered out — only file entries are converted to Files.
 * Files that cannot be accessed (e.g. permission errors) are silently skipped.
 *
 * @param dirEntry  The directory entry returned by webkitGetAsEntry()
 * @returns         Array of File objects for each readable child file
 */
export async function readFolderEntries(
  dirEntry: FileSystemDirectoryEntry
): Promise<File[]> {
  // Create a reader that can list this directory's contents
  const reader = dirEntry.createReader();
  const allEntries: FileSystemEntry[] = [];

  // Keep reading batches until the browser signals "no more entries"
  // (an empty array signals completion)
  while (true) {
    const batch = await readBatch(reader);
    if (batch.length === 0) break;
    allEntries.push(...batch);
  }

  // Keep only file entries — skip any sub-directories for MVP
  const fileEntries = allEntries.filter(
    (entry): entry is FileSystemFileEntry => entry.isFile
  );

  // Convert each FileSystemFileEntry into a native File object
  const files = await Promise.all(fileEntries.map(entryToFile));

  // Filter out any entries that could not be accessed (null results)
  return files.filter((f): f is File => f !== null);
}


// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * readBatch
 *
 * Promisified wrapper around FileSystemDirectoryReader.readEntries().
 * Returns one batch of FileSystemEntry items; returns an empty array when done.
 */
function readBatch(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(
      (entries) => resolve(entries),
      (err) => reject(err)
    );
  });
}

/**
 * entryToFile
 *
 * Converts a FileSystemFileEntry into a native File object.
 * Returns null if the file cannot be accessed (e.g. permission error).
 */
function entryToFile(entry: FileSystemFileEntry): Promise<File | null> {
  return new Promise((resolve) => {
    entry.file(
      (file) => resolve(file),
      () => resolve(null)    // access error → skip this file
    );
  });
}

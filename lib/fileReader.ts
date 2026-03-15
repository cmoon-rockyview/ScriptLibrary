/**
 * lib/fileReader.ts
 *
 * Shared utility for reading a browser File object as UTF-8 text.
 *
 * Extracted from DropZone.tsx so it can be reused by the folder import
 * feature (lib/folderImport.ts) without duplicating the code.
 */

/**
 * Reads a File object as a UTF-8 text string using the FileReader API.
 *
 * FileReader is callback-based, so this function wraps it in a Promise
 * so callers can use async/await instead.
 *
 * Returns null if the file cannot be read (e.g. binary files, locked files).
 * This is intentional — callers treat null as "skip this file".
 *
 * @param file  A browser File object (from a drop event or <input type="file">)
 * @returns     The file's text content, or null if reading failed
 */
export function readFileAsText(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();

    // Called when reading succeeds — result contains the file content as a string
    reader.onload = (e) => {
      const result = e.target?.result;
      resolve(typeof result === 'string' ? result : null);
    };

    // Called when reading fails — treat as unreadable and return null
    reader.onerror = () => resolve(null);

    // Read the file contents as UTF-8 encoded text
    reader.readAsText(file, 'utf-8');
  });
}

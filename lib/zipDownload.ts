/**
 * lib/zipDownload.ts
 *
 * Client-side utility that packages all scripts in a folder (and its
 * descendants) into a ZIP file and triggers a browser download.
 *
 * Uses JSZip — no server required.
 *
 * Sub-folder structure inside the ZIP:
 *   Root folder scripts  → at the zip root (no directory prefix)
 *   Child folder scripts → in a sub-directory named after the child folder
 *
 * File extensions are derived from the script's type:
 *   T-SQL / PL/SQL / MySQL → .sql
 *   Python                 → .py
 *   PowerShell             → .ps1
 *   Bash                   → .sh
 *   Other                  → .txt
 */

import JSZip from 'jszip';
import type { Script, Folder } from '@/types/script';
import type { ScriptType } from '@/types/script';

const SCRIPT_TYPE_EXT: Record<ScriptType, string> = {
  'T-SQL':      '.sql',
  'PL/SQL':     '.sql',
  'MySQL':      '.sql',
  'Python':     '.py',
  'PowerShell': '.ps1',
  'Bash':       '.sh',
  'Other':      '.txt',
};

/**
 * Build and download a ZIP file containing all scripts in `rootFolder`
 * and all of its descendant folders.
 */
export async function downloadFolderAsZip(
  rootFolder: Folder,
  allFolders: Folder[],
  allScripts: Script[],
): Promise<void> {
  // Collect root + all descendant folder IDs
  const folderIds = collectDescendantIds(rootFolder.id, allFolders);
  folderIds.add(rootFolder.id);

  // Filter scripts that belong to any of those folders
  const scripts = allScripts.filter(
    (s) => s.folder_id != null && folderIds.has(s.folder_id),
  );

  if (scripts.length === 0) {
    alert(`No scripts found in "${rootFolder.name}".`);
    return;
  }

  // Build folder_id → zip subdirectory path
  const pathMap = buildPathMap(rootFolder, allFolders);

  // Create the zip
  const zip = new JSZip();

  for (const script of scripts) {
    const dirPath = script.folder_id ? (pathMap.get(script.folder_id) ?? '') : '';
    const ext = SCRIPT_TYPE_EXT[script.script_type] ?? '.txt';
    // Sanitize title so it can be used as a filename (replace / and \ with -)
    const safeName = script.title.replace(/[/\\]/g, '-');
    const filename = `${safeName}${ext}`;
    const filePath = dirPath ? `${dirPath}/${filename}` : filename;
    zip.file(filePath, script.full_script ?? '');
  }

  // Generate blob and trigger download
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rootFolder.name}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Returns a Set of all folder IDs that are descendants of `folderId`
 * (children, grandchildren, etc.) — does NOT include `folderId` itself.
 */
function collectDescendantIds(folderId: string, allFolders: Folder[]): Set<string> {
  const ids = new Set<string>();
  const queue = [folderId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const f of allFolders) {
      if (f.parent_id === current) {
        ids.add(f.id);
        queue.push(f.id);
      }
    }
  }

  return ids;
}

/**
 * Returns a Map<folder_id, relativeZipPath>.
 * The root folder maps to '' (zip root).
 * Each descendant maps to a path relative to the root, e.g. "SubFolder/Nested".
 */
function buildPathMap(rootFolder: Folder, allFolders: Folder[]): Map<string, string> {
  const map = new Map<string, string>();
  map.set(rootFolder.id, '');

  const queue: Array<{ id: string; path: string }> = [
    { id: rootFolder.id, path: '' },
  ];

  while (queue.length > 0) {
    const { id, path } = queue.shift()!;
    for (const f of allFolders) {
      if (f.parent_id === id) {
        const childPath = path ? `${path}/${f.name}` : f.name;
        map.set(f.id, childPath);
        queue.push({ id: f.id, path: childPath });
      }
    }
  }

  return map;
}

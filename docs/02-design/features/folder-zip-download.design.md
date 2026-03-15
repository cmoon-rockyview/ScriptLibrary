# Design: folder-zip-download

## Overview
Client-side only. `jszip` builds the archive in the browser; a `<a>` tag triggers the download. No server route needed.

## New file: lib/zipDownload.ts

```ts
import JSZip from 'jszip';
import type { Script, Folder } from '@/types/script';
import type { ScriptType } from '@/types/script';

const EXT: Record<ScriptType, string> = {
  'T-SQL':      '.sql',
  'PL/SQL':     '.sql',
  'MySQL':      '.sql',
  'Python':     '.py',
  'PowerShell': '.ps1',
  'Bash':       '.sh',
  'Other':      '.txt',
};

export async function downloadFolderAsZip(
  rootFolder: Folder,
  allFolders: Folder[],
  allScripts: Script[],
): Promise<void> {
  // 1. Collect root + all descendant folder IDs
  const folderIds = collectDescendantIds(rootFolder.id, allFolders);
  folderIds.add(rootFolder.id);

  // 2. Filter scripts that belong to any of those folders
  const scripts = allScripts.filter(
    (s) => s.folder_id && folderIds.has(s.folder_id)
  );

  if (scripts.length === 0) {
    alert('No scripts found in this folder.');
    return;
  }

  // 3. Build a folder-id → path map for sub-directory names in the zip
  const pathMap = buildPathMap(rootFolder, allFolders);

  // 4. Create the zip
  const zip = new JSZip();
  for (const script of scripts) {
    const dirPath = script.folder_id ? (pathMap.get(script.folder_id) ?? '') : '';
    const ext = EXT[script.script_type] ?? '.txt';
    const filename = `${script.title}${ext}`;
    const filePath = dirPath ? `${dirPath}/${filename}` : filename;
    zip.file(filePath, script.full_script ?? '');
  }

  // 5. Generate and trigger download
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rootFolder.name}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

function collectDescendantIds(folderId: string, allFolders: Folder[]): Set<string> {
  const ids = new Set<string>();
  const queue = [folderId];
  while (queue.length) {
    const current = queue.shift()!;
    allFolders
      .filter((f) => f.parent_id === current)
      .forEach((f) => { ids.add(f.id); queue.push(f.id); });
  }
  return ids;
}

// Returns a map: folder_id → relative path inside the zip (empty string for root folder)
function buildPathMap(rootFolder: Folder, allFolders: Folder[]): Map<string, string> {
  const map = new Map<string, string>();
  map.set(rootFolder.id, '');

  // BFS from root to assign paths
  const queue: Array<{ id: string; path: string }> = [{ id: rootFolder.id, path: '' }];
  while (queue.length) {
    const { id, path } = queue.shift()!;
    allFolders
      .filter((f) => f.parent_id === id)
      .forEach((f) => {
        const childPath = path ? `${path}/${f.name}` : f.name;
        map.set(f.id, childPath);
        queue.push({ id: f.id, path: childPath });
      });
  }
  return map;
}
```

## ScriptList.tsx changes

### State
```ts
const [isZipping, setIsZipping] = useState(false);
```

### Handler
```ts
async function handleDownloadZip() {
  if (!selectedFolderId) return;
  const folder = folders.find((f) => f.id === selectedFolderId);
  if (!folder) return;
  setIsZipping(true);
  await downloadFolderAsZip(folder, folders, initialScripts);
  setIsZipping(false);
}
```

### Button placement
In the search bar row, right-aligned, shown only when `selectedFolderId !== null`:

```tsx
{selectedFolderId && (
  <button
    onClick={handleDownloadZip}
    disabled={isZipping}
    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold
               border border-slate-200 dark:border-slate-700
               bg-white dark:bg-slate-800
               text-slate-600 dark:text-slate-300
               hover:border-accent-400 hover:text-accent-600 transition-all
               disabled:opacity-50 disabled:cursor-not-allowed"
    title="Download all scripts in this folder as ZIP"
  >
    {isZipping ? 'Zipping…' : '↓ ZIP'}
  </button>
)}
```

## Acceptance Criteria
- [ ] `lib/zipDownload.ts` created with `downloadFolderAsZip`, `collectDescendantIds`, `buildPathMap`
- [ ] Extension map covers all 7 ScriptTypes
- [ ] Sub-folder scripts placed in named subdirectories
- [ ] Root folder scripts placed at zip root (no leading slash)
- [ ] Empty folder shows `alert()` instead of empty zip
- [ ] `isZipping` state disables button during generation
- [ ] jszip installed in package.json

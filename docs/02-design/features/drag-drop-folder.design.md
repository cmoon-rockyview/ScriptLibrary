# Design: Drag and Drop OS Folder Import

**Feature**: drag-drop-folder
**Phase**: Design
**Date**: 2026-03-13
**Status**: In Progress
**References**: `docs/01-plan/features/drag-drop-folder.plan.md`
**Prerequisites**:
- `drag-drop-import` design → `DropZone.tsx`, `FileImportQueue.tsx`, `DroppedFile` type, `FileReader` helpers
- `create-folders` design → `folders` DB table, `Folder` type, `FolderSidebar.tsx`, `ScriptList` folder state

---

## 1. Architecture Overview

This feature is an **orchestration layer** that composes the two prerequisite features. No new pages are needed. The primary change is in `DropZone.tsx`, which gains the ability to detect OS directory drops and dispatch them to a new orchestration path.

```
DropZone.tsx  (EXTENDED — detect directory vs file drop)
  │
  ├── [file drop path — UNCHANGED from 7-1]
  │     → readFileAsText() → DroppedFile[]
  │     → onFilesDropped(DroppedFile[])
  │           → FileImportQueue (no folder assignment)
  │
  └── [folder drop path — NEW in 7-3]
        → lib/folderReader.ts → readFolderEntries() → File[]
        → lib/folderImport.ts → matchOrCreateFolder() → folderId (Supabase)
        → build DroppedFile[] with preAssignedFolderId
        → onFilesDropped(DroppedFile[], folderId)
              → FileImportQueue (with preAssignedFolderId)
                    → ScriptForm (folder field pre-filled, read-only indicator)
                          → supabase.insert({ ...data, folder_id: folderId })
```

**No new dependencies.** Uses:
- `webkitGetAsEntry()` — standard browser FileSystem API (no polyfill needed)
- `FileSystemDirectoryReader.readEntries()` — reads directory children
- Existing `supabase` client (folder match + script insert)
- All existing `drag-drop-import` utilities (`readFileAsText`, `getScriptTypeFromFilename`, `getTitleFromFilename`, `DroppedFile`)
- All existing `create-folders` types (`Folder`) and Supabase table (`folders`)

---

## 2. Type Extension: `DroppedFile`

The existing `DroppedFile` interface (added by `drag-drop-import` in `types/script.ts`) is extended with one optional field:

```typescript
/**
 * Represents a single script file that the user dragged into the app.
 * Extended in drag-drop-folder (7-3) to carry a pre-assigned folder.
 */
export interface DroppedFile {
  filename: string;
  suggestedTitle: string;
  content: string;
  detectedType: ScriptType;

  /**
   * UUID of the virtual folder this file belongs to.
   * Set when the file was imported as part of an OS folder drop (7-3).
   * Undefined when the file was dropped individually (7-1).
   */
  preAssignedFolderId?: string;
}
```

This is a **backwards-compatible** extension — all 7-1 code paths leave `preAssignedFolderId` as `undefined` and are unaffected.

---

## 3. New Utility: `lib/folderReader.ts`

**File**: `lib/folderReader.ts`
**Purpose**: Read the direct children of a `FileSystemDirectoryEntry` and return them as `File[]`, filtered to text-based script files.

```typescript
/**
 * folderReader.ts
 *
 * Utility for reading the contents of a dropped OS folder.
 * Uses the FileSystem Access API (webkitGetAsEntry / FileSystemDirectoryReader).
 *
 * Reads only DIRECT children of the folder (no recursion — MVP).
 * Non-readable items (sub-folders, binary files) are filtered out.
 */

/**
 * Reads all direct-child files from a FileSystemDirectoryEntry.
 *
 * FileSystemDirectoryReader.readEntries() returns results in batches
 * (browser-dependent, often 100 per call). We call it in a loop until
 * the callback returns an empty array, which signals "no more entries".
 *
 * @param dirEntry  The directory entry from webkitGetAsEntry()
 * @returns         Array of File objects (sub-folders excluded)
 */
export async function readFolderEntries(
  dirEntry: FileSystemDirectoryEntry
): Promise<File[]> {
  // Get a reader for this directory's contents
  const reader = dirEntry.createReader();
  const allEntries: FileSystemEntry[] = [];

  // Read entries in batches until the browser signals completion (empty array)
  while (true) {
    const batch = await readEntriesBatch(reader);
    if (batch.length === 0) break;       // no more entries
    allEntries.push(...batch);
  }

  // Filter to file entries only — skip sub-directories for MVP
  const fileEntries = allEntries.filter(
    (entry): entry is FileSystemFileEntry => entry.isFile
  );

  // Convert each FileSystemFileEntry to a native File object
  const files = await Promise.all(fileEntries.map(entryToFile));
  return files.filter((f): f is File => f !== null);
}

/**
 * Promisified wrapper around FileSystemDirectoryReader.readEntries().
 * Returns one batch of FileSystemEntry items (may be empty when done).
 */
function readEntriesBatch(
  reader: FileSystemDirectoryReader
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject);
  });
}

/**
 * Converts a FileSystemFileEntry to a native File object.
 * Returns null if the file cannot be accessed.
 */
function entryToFile(entry: FileSystemFileEntry): Promise<File | null> {
  return new Promise((resolve) => {
    entry.file(
      (file) => resolve(file),
      () => resolve(null)          // access error → skip this file
    );
  });
}
```

---

## 4. New Utility: `lib/folderImport.ts`

**File**: `lib/folderImport.ts`
**Purpose**: Orchestrate the folder import flow — match or create a virtual folder by name, then build the `DroppedFile[]` queue with `preAssignedFolderId` set.

```typescript
/**
 * folderImport.ts
 *
 * Orchestrator for OS folder drag-and-drop import (feature 7-3).
 *
 * Steps:
 *  1. Look up the virtual folder by name in Supabase
 *  2. If not found, create it
 *  3. Read all script files from the OS folder entry
 *  4. Build DroppedFile[] with preAssignedFolderId set on each item
 */

import { supabase } from '@/lib/supabaseClient';
import { DEFAULT_USER } from '@/lib/constants';
import { DroppedFile, Folder } from '@/types/script';
import {
  getScriptTypeFromFilename,
  getTitleFromFilename,
} from '@/lib/constants';
import { readFolderEntries } from '@/lib/folderReader';
import { readFileAsText } from '@/lib/fileReader';   // shared helper from 7-1

/**
 * Result returned after processing a dropped OS folder.
 */
export interface FolderDropResult {
  /** The virtual folder that was matched or created */
  folder: Folder;

  /** Script files parsed and ready for the import queue */
  files: DroppedFile[];

  /** Filenames of files that were skipped (could not be read) */
  skippedFilenames: string[];
}

/**
 * Process a dropped OS folder:
 *  - match or create a virtual folder in Supabase
 *  - read and parse child files
 *  - return a queue-ready FolderDropResult
 *
 * @param dirEntry  FileSystemDirectoryEntry from webkitGetAsEntry()
 * @returns         FolderDropResult, or null if the folder could not be created
 */
export async function processFolderDrop(
  dirEntry: FileSystemDirectoryEntry
): Promise<FolderDropResult | null> {
  const folderName = dirEntry.name;

  // Step 1: Match or create the virtual folder
  const folder = await matchOrCreateFolder(folderName);
  if (!folder) return null;    // Supabase error — caller shows error message

  // Step 2: Read OS folder children as File objects
  const rawFiles = await readFolderEntries(dirEntry);

  // Step 3: Read text content and build DroppedFile items
  const files: DroppedFile[] = [];
  const skippedFilenames: string[] = [];

  for (const file of rawFiles) {
    const content = await readFileAsText(file);
    if (content === null) {
      // Could not read — binary or locked file
      skippedFilenames.push(file.name);
      continue;
    }
    files.push({
      filename:             file.name,
      suggestedTitle:       getTitleFromFilename(file.name),
      content,
      detectedType:         getScriptTypeFromFilename(file.name),
      preAssignedFolderId:  folder.id,    // pre-assign to the matched/created folder
    });
  }

  return { folder, files, skippedFilenames };
}

/**
 * Checks if a virtual folder with `name` already exists in Supabase.
 *  - If yes: returns the existing folder record.
 *  - If no:  inserts a new folder and returns it.
 *  - On error: returns null.
 *
 * The lookup is case-sensitive (matches Postgres TEXT equality).
 * The name is trimmed before comparison and insert.
 */
async function matchOrCreateFolder(name: string): Promise<Folder | null> {
  const trimmedName = name.trim();

  // Try to find an existing active folder with this name
  const { data: existing, error: findError } = await supabase
    .from('folders')
    .select('*')
    .eq('name', trimmedName)
    .eq('is_deleted', false)
    .maybeSingle();       // returns null (not an error) if not found

  if (findError) return null;
  if (existing) return existing as Folder;   // found — reuse it

  // Not found — create a new virtual folder
  const { data: created, error: createError } = await supabase
    .from('folders')
    .insert({ name: trimmedName, created_by: DEFAULT_USER })
    .select('*')
    .single();

  if (createError || !created) return null;
  return created as Folder;
}
```

> **Note on `readFileAsText`**: This helper is introduced in `drag-drop-import` (7-1) and lives in `lib/fileReader.ts` (extracted from `DropZone.tsx` for reuse). If not already extracted, extract it during 7-3 implementation.

---

## 5. Extended Component: `DropZone.tsx`

`DropZone` gains directory detection. The `onDrop` handler now inspects `e.dataTransfer.items` (instead of only `e.dataTransfer.files`) so it can call `webkitGetAsEntry()` and distinguish files from directories.

### 5.1 Updated Props

```typescript
interface DropZoneProps {
  children: React.ReactNode;

  /** Called when one or more individual files are dropped (7-1 path) */
  onFilesDropped: (files: DroppedFile[]) => void;

  /** Called when an OS folder is dropped (7-3 path) */
  onFolderDropped: (dirEntry: FileSystemDirectoryEntry) => void;
}
```

### 5.2 Updated `handleDrop` Logic

```typescript
async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
  e.preventDefault();
  setIsDragOver(false);

  // Use DataTransferItemList (not FileList) to distinguish files from directories.
  // items[] is only available synchronously during the event — capture it immediately.
  const items = Array.from(e.dataTransfer.items);

  // Check if ANY item is a directory
  const dirItem = items.find((item) => {
    const entry = item.webkitGetAsEntry?.();
    return entry?.isDirectory;
  });

  if (dirItem) {
    // Folder drop path (7-3): dispatch the first directory entry to the parent
    // MVP: only the first dropped directory is processed
    const entry = dirItem.webkitGetAsEntry() as FileSystemDirectoryEntry;
    onFolderDropped(entry);
    return;
  }

  // File drop path (7-1): unchanged — read files from FileList
  const fileList = Array.from(e.dataTransfer.files);
  const results: DroppedFile[] = [];

  for (const file of fileList) {
    const content = await readFileAsText(file);
    if (content === null) continue;
    results.push({
      filename:       file.name,
      suggestedTitle: getTitleFromFilename(file.name),
      content,
      detectedType:   getScriptTypeFromFilename(file.name),
    });
  }

  if (results.length > 0) {
    onFilesDropped(results);
  }
}
```

**Key decision**: When a directory is found in the drop, we dispatch immediately to `onFolderDropped` and return. The async reading and Supabase lookup happen in the **parent** (`ScriptList`) via `processFolderDrop()`, so the drop handler stays synchronous and fast.

---

## 6. Extended Component: `FileImportQueue.tsx`

`FileImportQueue` is extended to accept a pre-assigned folder ID and include it in each `supabase.insert` call.

### 6.1 Updated Props

```typescript
interface FileImportQueueProps {
  queue: DroppedFile[];
  onComplete: () => void;

  /**
   * Optional folder ID to assign to every script saved from this queue.
   * Set when the queue originated from an OS folder drop (7-3).
   * Undefined for individual file drops (7-1).
   */
  preAssignedFolderId?: string;
}
```

### 6.2 Updated `handleSave`

```typescript
async function handleSave(data: CreateScriptInput) {
  setIsSubmitting(true);
  setSaveError(null);
  try {
    const { error } = await supabase.from('scripts').insert({
      ...data,
      // Pre-assign folder when this queue came from an OS folder drop
      folder_id: preAssignedFolderId ?? data.folder_id ?? null,
      created_by: DEFAULT_USER,
      updated_by: DEFAULT_USER,
      version_no: 1,
    });
    if (error) throw error;
    advanceQueue();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    setSaveError(`Failed to save "${currentFile.filename}": ${message}`);
  } finally {
    setIsSubmitting(false);
  }
}
```

### 6.3 Updated UI: Folder Banner

When `preAssignedFolderId` is set, show a read-only folder indicator in the modal header:

```
┌──────────────────────────────────────────────────────────────┐
│  [×]   Import Script (2 of 5)                                │
│        📁 Folder: DatabaseMaintenance  (read-only indicator) │
├──────────────────────────────────────────────────────────────┤
│  [ScriptForm — same as before]                               │
│  ...                                                         │
└──────────────────────────────────────────────────────────────┘
```

The folder name is looked up from `preAssignedFolderId` using a `folderName` prop passed alongside the ID.

### 6.4 Updated Props (with folder name)

```typescript
interface FileImportQueueProps {
  queue: DroppedFile[];
  onComplete: () => void;
  preAssignedFolderId?: string;
  preAssignedFolderName?: string;   // display name for the header banner
}
```

---

## 7. Updated Component: `ScriptList.tsx`

### 7.1 New State

```typescript
// Tracks an in-progress folder import (set while processFolderDrop() is running)
const [folderImportState, setFolderImportState] = useState<{
  isProcessing: boolean;
  folderName: string;
  fileCount: number;
  skippedCount: number;
  folderId: string;
} | null>(null);
```

### 7.2 New Callback: `handleFolderDropped`

```typescript
async function handleFolderDropped(dirEntry: FileSystemDirectoryEntry) {
  // Show a loading indicator while we read the folder and query Supabase
  setFolderImportState({ isProcessing: true, folderName: dirEntry.name, fileCount: 0, skippedCount: 0, folderId: '' });

  const result = await processFolderDrop(dirEntry);

  if (!result || result.files.length === 0) {
    // Error or empty folder — clear state and optionally show error
    setFolderImportState(null);
    return;
  }

  // Update folders list if a new folder was created (so sidebar shows it immediately)
  const alreadyKnown = folders.some(f => f.id === result.folder.id);
  if (!alreadyKnown) {
    setFolders(prev =>
      [...prev, result.folder].sort((a, b) => a.name.localeCompare(b.name))
    );
  }

  // Show confirmation banner then open the queue
  setFolderImportState({
    isProcessing: false,
    folderName:   result.folder.name,
    fileCount:    result.files.length,
    skippedCount: result.skippedFilenames.length,
    folderId:     result.folder.id,
  });

  // Set the import queue — FileImportQueue will open with preAssignedFolderId
  setImportQueue(result.files);
}
```

### 7.3 Updated DropZone Integration

```tsx
<DropZone
  onFilesDropped={handleFilesDropped}
  onFolderDropped={handleFolderDropped}   // NEW
>
  {/* Confirmation banner — shown after folder is processed, before stepper starts */}
  {folderImportState && !folderImportState.isProcessing && importQueue.length > 0 && (
    <FolderImportBanner
      folderName={folderImportState.folderName}
      fileCount={folderImportState.fileCount}
      skippedCount={folderImportState.skippedCount}
    />
  )}

  {/* Import queue modal — now receives preAssignedFolderId */}
  {importQueue.length > 0 && (
    <FileImportQueue
      queue={importQueue}
      onComplete={handleImportComplete}
      preAssignedFolderId={folderImportState?.folderId}
      preAssignedFolderName={folderImportState?.folderName}
    />
  )}

  {/* Rest of existing layout unchanged */}
  ...
</DropZone>
```

---

## 8. New Component: `FolderImportBanner` (inline, small)

A non-blocking information strip rendered above the script list after a folder is processed, before the import stepper opens. Disappears when the queue is cleared.

```typescript
// Inline in ScriptList.tsx — too small to warrant a separate file

function FolderImportBanner({
  folderName,
  fileCount,
  skippedCount,
}: {
  folderName: string;
  fileCount: number;
  skippedCount: number;
}) {
  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-2 mb-4 text-sm text-indigo-800 flex items-center gap-2">
      <span>📁</span>
      <span>
        <strong>{folderName}</strong> — {fileCount} script{fileCount !== 1 ? 's' : ''} ready to import
        {skippedCount > 0 && (
          <span className="text-slate-500 ml-1">({skippedCount} file{skippedCount !== 1 ? 's' : ''} skipped)</span>
        )}
      </span>
    </div>
  );
}
```

---

## 9. State Flow Diagram

```
User drags an OS folder onto the page
        │
DropZone.onDrop
  → items[0].webkitGetAsEntry() → isDirectory === true
  → call onFolderDropped(dirEntry)
        │
ScriptList.handleFolderDropped(dirEntry)
  → setFolderImportState({ isProcessing: true, ... })  ← shows loading
  → await processFolderDrop(dirEntry)
        │
        ├── folderImport.matchOrCreateFolder(dirEntry.name)
        │     → supabase: SELECT folders WHERE name = X AND is_deleted = false
        │     → [found]  → return existing Folder
        │     → [not found] → INSERT folders { name: X } → return new Folder
        │
        ├── folderReader.readFolderEntries(dirEntry)
        │     → FileSystemDirectoryReader.readEntries() loop
        │     → returns File[]
        │
        └── for each File:
              → readFileAsText(file) → content
              → build DroppedFile { ..., preAssignedFolderId: folder.id }
        │
result = { folder, files, skippedFilenames }
        │
ScriptList:
  → if new folder: setFolders([...folders, result.folder])  ← sidebar updates immediately
  → setFolderImportState({ isProcessing: false, ... })
  → setImportQueue(result.files)
        │
FileImportQueue renders (preAssignedFolderId = folder.id)
  → header shows "📁 Folder: X"
  → ScriptForm pre-filled for each file
        │
   ┌────┴──────────────────┐
   │ User clicks Save       │ User clicks Skip
   │                        │
   ▼                        ▼
handleSave(data)         handleSkip()
  → supabase.insert({       → advanceQueue()
      ...data,
      folder_id: folderId,
      ...
    })
  → advanceQueue()
        │
   All files done?
   → onComplete()
   → setImportQueue([])
   → setFolderImportState(null)
   → router.refresh()   ← sidebar count badges and list update
   → setSelectedFolderId(folder.id)  ← navigate to the new folder view
```

---

## 10. Visual States Reference

| State | DropZone | Banner | FileImportQueue |
|-------|----------|--------|-----------------|
| Idle | Normal | Hidden | Hidden |
| Drag over | Indigo ring + "Drop scripts here" | Hidden | Hidden |
| Folder dropped, processing | Normal | Hidden (loading) | Hidden |
| Processing complete | Normal | Visible (file count) | Modal open |
| Saving a file | Normal | Visible | "Saving…" disabled |
| All files done | Normal | Hidden | Modal closes |

---

## 11. Folder Structure Changes

```diff
 components/
 ├── DropZone.tsx          ← EXTENDED: add onFolderDropped prop + directory detection
 ├── FileImportQueue.tsx   ← EXTENDED: add preAssignedFolderId/Name props + folder banner in header
 ├── ScriptList.tsx        ← EXTENDED: add handleFolderDropped, folderImportState, FolderImportBanner
 ...

 lib/
+├── folderReader.ts       ← NEW: readFolderEntries()
+├── folderImport.ts       ← NEW: processFolderDrop(), matchOrCreateFolder()
 ├── constants.ts          ← unchanged (helpers already added by 7-1)
+└── fileReader.ts         ← EXTRACT from DropZone.tsx (readFileAsText) if not already standalone

 types/
 └── script.ts             ← EXTEND: add optional preAssignedFolderId to DroppedFile
```

---

## 12. Implementation Order

| Step | Task | Files |
|------|------|-------|
| 1 | Extract `readFileAsText` from `DropZone.tsx` into `lib/fileReader.ts` if needed | `lib/fileReader.ts`, `components/DropZone.tsx` |
| 2 | Add `preAssignedFolderId?` to `DroppedFile` in `types/script.ts` | `types/script.ts` |
| 3 | Implement `lib/folderReader.ts` | `lib/folderReader.ts` |
| 4 | Implement `lib/folderImport.ts` (`processFolderDrop`, `matchOrCreateFolder`) | `lib/folderImport.ts` |
| 5 | Extend `DropZone.tsx` — add `onFolderDropped` prop + directory detection in `handleDrop` | `components/DropZone.tsx` |
| 6 | Extend `FileImportQueue.tsx` — add `preAssignedFolderId/Name` props + folder banner | `components/FileImportQueue.tsx` |
| 7 | Extend `ScriptList.tsx` — add `handleFolderDropped`, `folderImportState`, `FolderImportBanner`, wire to DropZone | `components/ScriptList.tsx` |
| 8 | Manual test: drop a folder → new virtual folder created, files queued, scripts saved with `folder_id` | — |
| 9 | Manual test: drop same-named folder again → no duplicate folder created, files merged into existing | — |
| 10 | Manual test: drop folder with mixed files (some binary) → binary files skipped, warning shown | — |
| 11 | Manual test: existing 7-1 file drop still works normally | — |
| 12 | Manual test: existing 7-2 folder sidebar interactions unaffected | — |

---

## 13. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Drag OS folder onto drop zone → triggers folder import flow | `DropZone.handleDrop` → `webkitGetAsEntry().isDirectory` → `onFolderDropped` |
| AC-02 | Virtual folder with same name created in Supabase | `folderImport.matchOrCreateFolder` → `supabase.insert` |
| AC-03 | Same-named folder exists → no duplicate | `matchOrCreateFolder` → `supabase.select().maybeSingle()` → return existing |
| AC-04 | Script files in OS folder queued with auto-detected types | `readFolderEntries` → `readFileAsText` → `getScriptTypeFromFilename` → `DroppedFile[]` |
| AC-05 | Each script pre-assigned `folder_id` | `DroppedFile.preAssignedFolderId = folder.id` → `FileImportQueue.handleSave` → `supabase.insert({ folder_id })` |
| AC-06 | Confirmation banner shows folder name + file count | `FolderImportBanner` component in `ScriptList` |
| AC-07 | User steps through files and can edit metadata | `FileImportQueue` stepper — unchanged from 7-1 |
| AC-08 | Non-script files skipped with warning | `readFileAsText` returns `null` → `skippedFilenames[]` → banner shows skip count |
| AC-09 | After import, Script List shows new folder selected | `handleImportComplete` → `setSelectedFolderId(folder.id)` + `router.refresh()` |
| AC-10 | Mixed drop (files + folders) handled correctly | `DropZone.handleDrop` — if any `isDirectory` found → folder path; otherwise → file path |
| AC-11 | Sub-folders inside OS folder ignored | `readFolderEntries` filters `entry.isFile` only |
| AC-12 | 7-1 and 7-2 flows unaffected | `onFolderDropped` is a new prop with `undefined` default; existing `onFilesDropped` path unchanged |

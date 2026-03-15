# Design: Drag and Drop Script Import

**Feature**: drag-drop-import
**Phase**: Design
**Date**: 2026-03-13
**Status**: In Progress
**References**: `docs/01-plan/features/drag-drop-import.plan.md`

---

## 1. Architecture Overview

The drag-and-drop import feature is **entirely client-side** — no new API routes or Supabase schema changes are required. It layers on top of the existing List page by:

1. Wrapping `ScriptList` with a `DropZone` that listens for drag-and-drop events.
2. When files are dropped, a `FileImportQueue` modal overlay opens on top of the list.
3. The modal renders the **existing `ScriptForm`** with pre-filled `initialValues` (re-use, no duplication).
4. On "Save", the same Supabase insert used by the Create Script page is called.

```
app/page.tsx  (server component — unchanged)
  └── ScriptList.tsx  (client component — add DropZone wrapper)
        └── DropZone.tsx  (NEW — drag events + file reading)
              └── FileImportQueue.tsx  (NEW — modal overlay + queue state)
                    └── ScriptForm.tsx  (EXISTING — pre-filled via initialValues)
```

**No new dependencies required.** Uses:
- Native HTML5 drag-and-drop events (`dragover`, `dragleave`, `drop`)
- Browser `FileReader` API for reading file content
- Existing `ScriptForm`, `SCRIPT_TYPES`, `ScriptType`, Supabase client

---

## 2. New Type: `DroppedFile`

Add to `types/script.ts` (append — do not replace existing types):

```typescript
/**
 * Represents a single script file that the user dragged into the app.
 * Created client-side when files are dropped; never stored directly.
 */
export interface DroppedFile {
  /** Original filename including extension, e.g. "backup_users.py" */
  filename: string;

  /** Filename without extension — used as the suggested title */
  suggestedTitle: string;

  /** Text content read from the file — becomes full_script */
  content: string;

  /** Auto-detected script type based on file extension */
  detectedType: ScriptType;
}
```

---

## 3. Extension → ScriptType Mapping

Add to `lib/constants.ts` (append):

```typescript
/**
 * Maps file extensions (with leading dot) to a ScriptType value.
 * Used by the drag-and-drop import feature to auto-detect script type.
 *
 * .sql defaults to T-SQL — user can change it in the import form.
 */
export const EXTENSION_TO_SCRIPT_TYPE: Record<string, ScriptType> = {
  '.sql':  'T-SQL',
  '.py':   'Python',
  '.ps1':  'PowerShell',
  '.sh':   'Bash',
  '.bash': 'Bash',
};

/**
 * Derives the ScriptType from a filename.
 * Falls back to 'Other' for unknown extensions.
 *
 * Examples:
 *   "backup.py"    → "Python"
 *   "audit.sql"    → "T-SQL"
 *   "setup.sh"     → "Bash"
 *   "report.txt"   → "Other"
 */
export function getScriptTypeFromFilename(filename: string): ScriptType {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot === -1) return 'Other';
  const ext = filename.slice(lastDot).toLowerCase();
  return EXTENSION_TO_SCRIPT_TYPE[ext] ?? 'Other';
}

/**
 * Strips the file extension from a filename to produce a suggested title.
 *
 * Examples:
 *   "backup_users.py"   → "backup_users"
 *   "audit_logins.sql"  → "audit_logins"
 *   "README"            → "README"
 */
export function getTitleFromFilename(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot === -1 ? filename : filename.slice(0, lastDot);
}
```

---

## 4. Component: `DropZone`

**File**: `components/DropZone.tsx`
**Type**: Client component (`'use client'`)

### 4.1 Props

```typescript
interface DropZoneProps {
  /** The page content to render inside the drop zone */
  children: React.ReactNode;

  /** Called when one or more valid text files are dropped */
  onFilesDropped: (files: DroppedFile[]) => void;
}
```

### 4.2 State

```typescript
// true while cursor is dragging over the zone — toggles visual highlight
const [isDragOver, setIsDragOver] = useState(false);
```

### 4.3 Event Handlers

| Event | Action |
|-------|--------|
| `onDragOver` | `e.preventDefault()` + `setIsDragOver(true)` |
| `onDragLeave` | `setIsDragOver(false)` (only when leaving the outer div) |
| `onDrop` | `e.preventDefault()` + `setIsDragOver(false)` + read files |

### 4.4 File Reading Logic

```typescript
// Called inside onDrop
async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
  e.preventDefault();
  setIsDragOver(false);

  // e.dataTransfer.files is a FileList (not a regular array)
  const fileList = Array.from(e.dataTransfer.files);

  // Filter: only accept files we can read as text
  // We attempt to read all dropped files; FileReader will handle errors
  const results: DroppedFile[] = [];

  for (const file of fileList) {
    const content = await readFileAsText(file); // see below
    if (content === null) continue;             // skip unreadable files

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

/**
 * Reads a File object as a UTF-8 text string using the FileReader API.
 * Returns null if the file cannot be read (e.g. binary files).
 */
function readFileAsText(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload  = (e) => resolve(e.target?.result as string ?? null);
    reader.onerror = () => resolve(null);
    reader.readAsText(file, 'utf-8');
  });
}
```

### 4.5 Rendered JSX (structure)

```
<div
  onDragOver={...}
  onDragLeave={...}
  onDrop={...}
  className={isDragOver ? "ring-2 ring-indigo-500 bg-indigo-50/30 ..." : "..."}
>
  {isDragOver && (
    // Full-page overlay hint
    <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none">
      <div className="bg-white border-2 border-dashed border-indigo-400 rounded-2xl px-12 py-8 shadow-xl text-center">
        <p className="text-xl font-semibold text-indigo-600">Drop scripts to import</p>
        <p className="text-sm text-slate-500 mt-1">Multiple files supported</p>
      </div>
    </div>
  )}
  {children}
</div>
```

---

## 5. Component: `FileImportQueue`

**File**: `components/FileImportQueue.tsx`
**Type**: Client component (`'use client'`)

### 5.1 Props

```typescript
interface FileImportQueueProps {
  /** The files to import, in order */
  queue: DroppedFile[];

  /** Called when the user finishes all files (saves or skips each one) */
  onComplete: () => void;
}
```

### 5.2 State

```typescript
// Index of the file currently being shown in the form
const [currentIndex, setCurrentIndex] = useState(0);

// True while the Supabase insert is in progress
const [isSubmitting, setIsSubmitting] = useState(false);

// Non-blocking error message shown if a save fails
const [saveError, setSaveError] = useState<string | null>(null);
```

### 5.3 Derived Values

```typescript
const currentFile = queue[currentIndex];
const totalFiles  = queue.length;
const isLastFile  = currentIndex === totalFiles - 1;
```

### 5.4 Save Handler

```typescript
async function handleSave(data: CreateScriptInput) {
  setIsSubmitting(true);
  setSaveError(null);
  try {
    const { error } = await supabase.from('scripts').insert({
      ...data,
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

function handleSkip() {
  advanceQueue();
}

function advanceQueue() {
  if (isLastFile) {
    onComplete(); // close the modal, list page refreshes
  } else {
    setCurrentIndex((i) => i + 1);
    setSaveError(null);
  }
}
```

### 5.5 UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│  [×]                         Import Script (2 of 3)          │  ← header + progress
├──────────────────────────────────────────────────────────────┤
│  File: backup_users.py  •  Detected: Python  (editable ↓)   │  ← file info strip
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  [ScriptForm with initialValues pre-filled]                  │
│    Title:       backup_users                                 │
│    Script Type: Python  ▼  (auto-selected, user can change)  │
│    Script:      <file content pre-filled>                    │
│    Task:        (empty — user fills)                         │
│    Purpose:     (empty — user fills)                         │
│    Note:        (empty — user fills)                         │
│    Tags:        (empty — user fills)                         │
│                                                              │
│  ❌ Save error message (if any)                              │
│                                            [Skip] [Save & Next ▶] │  ← action buttons
└──────────────────────────────────────────────────────────────┘
```

**Button labels:**
- Last file in queue: `[Skip]` and `[Save & Import]`
- Not last: `[Skip]` and `[Save & Next ▶]`

**Modal overlay**: Full-screen backdrop (`fixed inset-0 z-50 bg-black/40`) with a centered white panel (`max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl p-8`).

### 5.6 Progress Indicator

Show `"File 2 of 3"` in the modal header. For multiple files also show a simple dot/step indicator:

```
● ● ○     ← filled dots = done/current, empty = remaining
```

---

## 6. Integration into `ScriptList.tsx`

`ScriptList.tsx` is the existing client component that owns search/filter state. Wrap its return value with `DropZone` and add `FileImportQueue` when the queue is non-empty.

### 6.1 New State in `ScriptList`

```typescript
// The queue of dropped files; empty = no import modal visible
const [importQueue, setImportQueue] = useState<DroppedFile[]>([]);
```

### 6.2 Callbacks

```typescript
// Called by DropZone when files are dropped
function handleFilesDropped(files: DroppedFile[]) {
  setImportQueue(files);
}

// Called by FileImportQueue when user finishes all files
function handleImportComplete() {
  setImportQueue([]);
  // Re-fetch the script list so newly saved scripts appear
  router.refresh();  // Next.js App Router: refetches server component data
}
```

### 6.3 Render Structure

```tsx
return (
  <DropZone onFilesDropped={handleFilesDropped}>

    {/* Import modal — only rendered when files have been dropped */}
    {importQueue.length > 0 && (
      <FileImportQueue
        queue={importQueue}
        onComplete={handleImportComplete}
      />
    )}

    {/* Existing list UI — SearchBar, ScriptTypeFilter, ScriptCard list */}
    ...existing JSX...

  </DropZone>
);
```

---

## 7. ScriptForm — No Changes Required

`ScriptForm` already accepts `initialValues` (verified in `components/ScriptForm.tsx:38-48`). The `FileImportQueue` passes:

```typescript
initialValues={{
  title:       currentFile.suggestedTitle,
  script_type: currentFile.detectedType,
  full_script: currentFile.content,
  task:        '',
  purpose:     '',
  note:        '',
  tags:        [],
}}
```

No modifications to `ScriptForm.tsx` are needed.

---

## 8. State Flow Diagram

```
User drags files over the page
        │
        ▼
DropZone.onDragOver → setIsDragOver(true) → show drop overlay hint
        │
User releases (drop)
        │
        ▼
DropZone.onDrop
  → readFileAsText() for each file (async, sequential)
  → build DroppedFile[]
  → call onFilesDropped(DroppedFile[])
        │
        ▼
ScriptList: setImportQueue(files)
        │
        ▼
FileImportQueue renders (currentIndex = 0)
  → ScriptForm pre-filled with queue[0]
        │
   ┌────┴─────────────────┐
   │ User clicks Save      │ User clicks Skip
   │                       │
   ▼                       ▼
handleSave(data)        handleSkip()
  → supabase.insert()     │
  → on success:           │
  → advanceQueue()    ────┘
        │
   ┌────┴─────────────────┐
   │ More files in queue   │ Last file done
   │                       │
   ▼                       ▼
currentIndex++          onComplete()
(show next file)          → setImportQueue([])
                          → router.refresh()
                          (modal closes, list reloads)
```

---

## 9. Visual States Reference

| State | DropZone appearance | FileImportQueue |
|-------|---------------------|-----------------|
| Idle | Normal (no visual change) | Hidden |
| Drag over page | Subtle indigo ring + "Drop scripts here" overlay | Hidden |
| Files dropped | Normal | Modal open, first file shown |
| Saving | Normal | "Saving…" button, form disabled |
| Save error | Normal | Red error message below form |
| All files done | Normal | Modal closes, list refreshes |

---

## 10. Folder Structure Changes

```diff
 components/
 ├── NavBar.tsx
 ├── ScriptCard.tsx
 ├── ScriptList.tsx          ← modified: add DropZone + importQueue state
 ├── SearchBar.tsx
 ├── ScriptTypeFilter.tsx
 ├── ScriptPreview.tsx
 ├── CopyButton.tsx
 ├── ScriptForm.tsx          ← no changes needed (initialValues already supported)
 ├── DeleteConfirmDialog.tsx
 ├── TagBadge.tsx
+├── DropZone.tsx            ← NEW
+└── FileImportQueue.tsx     ← NEW

 lib/
+└── constants.ts            ← append: EXTENSION_TO_SCRIPT_TYPE, getScriptTypeFromFilename, getTitleFromFilename

 types/
+└── script.ts               ← append: DroppedFile interface
```

---

## 11. Implementation Order

| Step | Task | Files |
|------|------|-------|
| 1 | Add `DroppedFile` type | `types/script.ts` |
| 2 | Add extension mapping helpers | `lib/constants.ts` |
| 3 | Build `DropZone` component | `components/DropZone.tsx` |
| 4 | Build `FileImportQueue` component | `components/FileImportQueue.tsx` |
| 5 | Integrate into `ScriptList` | `components/ScriptList.tsx` |
| 6 | Manual test: single `.py` file drop | — |
| 7 | Manual test: multi-file drop + skip flow | — |
| 8 | Manual test: unknown extension → `Other` | — |
| 9 | Manual test: existing CRUD flows unaffected | — |

---

## 12. Acceptance Criteria (Design Traceability)

| AC | Plan Criteria | Design Component |
|----|--------------|-----------------|
| AC-01 | Drop single `.py` → `script_type = Python`, content populated | `DropZone` → `getScriptTypeFromFilename` + `FileImportQueue` → `ScriptForm initialValues` |
| AC-02 | Drop `.sql` → `script_type = T-SQL` (editable) | `EXTENSION_TO_SCRIPT_TYPE['.sql'] = 'T-SQL'` in `constants.ts` |
| AC-03 | Multiple files → stepped queue | `FileImportQueue` `currentIndex` state + "Save & Next" flow |
| AC-04 | Visual drag-over highlight | `DropZone` `isDragOver` state → indigo ring + overlay |
| AC-05 | File content in `full_script` | `readFileAsText` + `DroppedFile.content` → `ScriptForm initialValues.full_script` |
| AC-06 | Filename (no ext) as editable title | `getTitleFromFilename` → `ScriptForm initialValues.title` |
| AC-07 | User must save explicitly | `FileImportQueue` only calls `supabase.insert` on `handleSave`, not automatically |
| AC-08 | Unknown extension → `Other` | `getScriptTypeFromFilename` fallback `?? 'Other'` |
| AC-09 | Existing flows unaffected | `ScriptForm` unchanged; `DropZone` only wraps, does not replace existing JSX |

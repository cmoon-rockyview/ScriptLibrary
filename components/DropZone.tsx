/**
 * components/DropZone.tsx
 *
 * A wrapper component that turns any page area into a drag-and-drop target
 * for script FILES and OS FOLDERS.
 *
 * How drag-and-drop works (HTML5 drag API):
 *   - dragenter  → fires when a dragged item enters this element
 *   - dragleave  → fires when a dragged item leaves this element
 *   - dragover   → fires continuously while dragging over this element
 *                  (you MUST call e.preventDefault() here or the browser
 *                  will refuse to accept the drop)
 *   - drop       → fires when the user releases the mouse button
 *
 * The drag counter trick:
 *   dragenter/dragleave also fire when moving between CHILD elements inside
 *   the drop zone. Without the counter, isDragOver would flicker on/off as
 *   the cursor moves across child elements. By counting enters and leaves,
 *   we only hide the overlay when the cursor truly leaves the outer boundary.
 *
 * Drop routing:
 *   On drop, we inspect e.dataTransfer.items[] using webkitGetAsEntry() to
 *   check whether the dropped item is a FILE or a DIRECTORY:
 *     - DIRECTORY → call onFolderDropped with the FileSystemDirectoryEntry
 *     - FILE(s)   → read all as text → call onFilesDropped with DroppedFile[]
 *
 *   This is why we use dataTransfer.items instead of dataTransfer.files —
 *   the items API gives us access to webkitGetAsEntry() which can distinguish
 *   between files and directories. dataTransfer.files only gives us File objects
 *   and cannot represent directories.
 *
 * Props:
 *   children         — the page content rendered inside the drop zone
 *   onFilesDropped   — called when one or more script FILES are dropped
 *   onFolderDropped  — called when an OS FOLDER is dropped
 */

'use client';

import { useRef, useState } from 'react';
import { getScriptTypeFromFilename, getTitleFromFilename } from '@/lib/constants';
import { readFileAsText } from '@/lib/fileReader';
import type { DroppedFile } from '@/types/script';

interface DropZoneProps {
  /** The page content to render inside the drop zone */
  children: React.ReactNode;

  /** Called with the parsed DroppedFile list after the user drops individual files */
  onFilesDropped: (files: DroppedFile[]) => void;

  /**
   * Called with the FileSystemDirectoryEntry when the user drops an OS folder.
   * The caller is responsible for reading the folder's contents asynchronously.
   */
  onFolderDropped: (dirEntry: FileSystemDirectoryEntry) => void;
}

export default function DropZone({ children, onFilesDropped, onFolderDropped }: DropZoneProps) {
  // Whether the user is currently hovering over us with dragged items
  const [isDragOver, setIsDragOver] = useState(false);

  // Counter to handle nested drag events from child elements (see comment above)
  const dragCounter = useRef(0);

  // ── dragenter: cursor entered the zone (or a child element) ──────────────
  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragCounter.current += 1;

    // Only activate visual feedback when we actually have files being dragged
    // (not text selections or other drag types)
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragOver(true);
    }
  }

  // ── dragleave: cursor left the zone (or a child element) ─────────────────
  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragCounter.current -= 1;

    // Only turn off the overlay when we have fully left the outer container
    if (dragCounter.current === 0) {
      setIsDragOver(false);
    }
  }

  // ── dragover: cursor is moving over the zone ──────────────────────────────
  // Must call preventDefault() to signal the browser we accept drops here.
  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
  }

  // ── drop: user released the mouse — route to file or folder handler ───────
  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();

    // Reset the counter and hide the overlay immediately
    dragCounter.current = 0;
    setIsDragOver(false);

    // Use dataTransfer.items (not .files) so we can call webkitGetAsEntry()
    // to distinguish between dropped files and dropped directories.
    //
    // IMPORTANT: items[] is only accessible synchronously during the drop event.
    // We must inspect it here before any async operations.
    const items = Array.from(e.dataTransfer.items);
    if (items.length === 0) return;

    // Check if the first dropped item is a directory
    const firstEntry = items[0].webkitGetAsEntry?.();

    if (firstEntry?.isDirectory) {
      // Folder drop path (feature 7-3):
      // Pass the FileSystemDirectoryEntry to the parent — it will read
      // the folder contents and handle the Supabase folder match/create.
      // MVP: only the first dropped directory is processed.
      onFolderDropped(firstEntry as FileSystemDirectoryEntry);
      return;
    }

    // File drop path (feature 7-1):
    // Fall back to reading from dataTransfer.files (the standard FileList).
    // This handles single and multiple file drops.
    const fileList = Array.from(e.dataTransfer.files);
    if (fileList.length === 0) return;

    const results: DroppedFile[] = [];
    for (const file of fileList) {
      const content = await readFileAsText(file);

      // Skip files that could not be read as text (e.g. binary files)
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

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      // Apply a subtle violet ring when the user is dragging over the zone
      className={`min-h-screen transition-all duration-200 ${
        isDragOver ? 'ring-4 ring-violet-400 ring-inset bg-violet-50/20' : ''
      }`}
    >
      {/* ── Drag-over overlay hint ───────────────────────────────────────────
          This full-page overlay appears while the user is dragging items.
          pointer-events-none stops it from interfering with drag events.      */}
      {isDragOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none bg-violet-900/10 backdrop-blur-sm">
          <div className="bg-white border-2 border-dashed border-violet-400 rounded-3xl px-16 py-10 shadow-2xl text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-violet-100 to-purple-100 rounded-2xl flex items-center justify-center">
              <svg className="w-8 h-8 text-violet-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6M16 6l5 5-7 7M4 13a5 5 0 0115.9 6M16 20l-5-5" />
              </svg>
            </div>
            <p className="text-xl font-bold text-violet-700">Drop to import</p>
            <p className="text-sm text-slate-500 mt-2">Script files or a folder</p>
          </div>
        </div>
      )}

      {/* Render the wrapped page content */}
      {children}
    </div>
  );
}

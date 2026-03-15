/**
 * components/ScriptList.tsx
 *
 * The main content area of the Script List page.
 *
 * Layout: two-column flex — FolderSidebar on the left, script content on the right.
 *
 * State managed here:
 *   - selectedFolderId  — which folder the user has clicked (null = All Scripts)
 *   - folders           — live list of virtual folders (updated after CRUD)
 *   - searchTerm        — text in the search bar
 *   - activeTab         — which script-type tab is selected
 *   - importQueue       — files dropped from the OS (file import feature)
 *
 * Filtering order (folder selected):
 *   1. Folder filter (selectedFolderId) — direct scripts only (drill-down model)
 *   2. Type tab filter (activeTab)      ↘
 *   3. Search term filter (searchTerm)  → filteredScripts  (rendered)
 *
 * Drill-down model (feature 7-9/7-10):
 *   When a folder is selected, the right panel shows:
 *     a) FolderCard rows for each direct child folder
 *     b) ScriptCard rows for scripts directly in that folder only
 *   Clicking a FolderCard drills into it (updates selectedFolderId).
 *   "All Scripts" view (selectedFolderId = null) is unchanged.
 */

'use client';

import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import SearchBar from '@/components/SearchBar';
import ScriptCard from '@/components/ScriptCard';
import ScriptPreviewModal from '@/components/ScriptPreviewModal';
import FolderCard from '@/components/FolderCard';
import FolderSidebar from '@/components/FolderSidebar';
import ScriptForm from '@/components/ScriptForm';
import DropZone from '@/components/DropZone';
import FileImportQueue from '@/components/FileImportQueue';
import { supabase } from '@/lib/supabase';
import { processFolderDrop } from '@/lib/folderImport';
import { downloadFolderAsZip } from '@/lib/zipDownload';
import { buildScriptCountByFolder } from '@/lib/folderTree';
import type { Script, DroppedFile, Folder, CreateScriptInput } from '@/types/script';
import type { ScriptType } from '@/types/script';

interface ScriptListProps {
  initialScripts: Script[];
  initialFolders: Folder[];
}

const PAGE_SIZE_OPTIONS = [10, 30, 50, 100] as const;
type PageSize = typeof PAGE_SIZE_OPTIONS[number];

export default function ScriptList({ initialScripts, initialFolders }: ScriptListProps) {
  const router = useRouter();

  // ── Search / tab / sort state ─────────────────────────────────────────
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<ScriptType | 'All'>('All');
  type SortKey = 'name' | 'updated_at';
  type SortDir = 'asc' | 'desc';
  const [sortKey, setSortKey] = useState<SortKey>('updated_at');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [pageSize, setPageSize] = useState<PageSize>(30);
  const [currentPage, setCurrentPage] = useState(0);

  // ── Folder state ──────────────────────────────────────────────────────
  // folders is kept in state so CRUD operations update the sidebar immediately
  // without needing a full server refresh.
  const [folders, setFolders] = useState<Folder[]>(initialFolders);

  // null = "All Scripts" view; string = show only scripts with that folder_id
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  // ── ZIP download state ────────────────────────────────────────────────
  const [isZipping, setIsZipping] = useState(false);

  // ── Script preview modal state ────────────────────────────────────────
  const [previewScript, setPreviewScript] = useState<Script | null>(null);

  // ── Inline script creation state ──────────────────────────────────────
  const [showScriptForm, setShowScriptForm] = useState(false);
  const [formFolderId, setFormFolderId] = useState<string | null>(null);
  const [isSubmittingScript, setIsSubmittingScript] = useState(false);

  function handleOpenScriptForm(folderId: string | null) {
    setFormFolderId(folderId);
    setShowScriptForm(true);
  }

  async function handleCreateScript(data: CreateScriptInput) {
    setIsSubmittingScript(true);

    const { data: { user } } = await supabase.auth.getUser();
    const userEmail = user?.email ?? 'local_user';

    const { error } = await supabase
      .from('scripts')
      .insert({
        title: data.title,
        script_type: data.script_type,
        full_script: data.full_script ?? null,
        task: data.task ?? null,
        purpose: data.purpose ?? null,
        note: data.note ?? null,
        tags: data.tags ?? [],
        folder_id: data.folder_id ?? null,
        created_by: userEmail,
        updated_by: userEmail,
        version_no: 1,
      });

    if (!error) {
      router.refresh();
      setShowScriptForm(false);
    }

    setIsSubmittingScript(false);
  }

  // ── File import state (from DropZone / drag-from-OS feature) ──────────
  const [importQueue, setImportQueue] = useState<DroppedFile[]>([]);

  // Tracks the active folder import (set while processFolderDrop() is running
  // and while the FileImportQueue modal is open for a folder-sourced queue).
  const [folderImportState, setFolderImportState] = useState<{
    isProcessing: boolean;   // true while reading folder + querying Supabase
    folderName: string;
    fileCount: number;
    skippedCount: number;
    folderId: string;
  } | null>(null);

  function handleFilesDropped(files: DroppedFile[]) {
    setImportQueue(files);
  }

  // Called when the user drops an OS folder onto the DropZone.
  // Reads all child files, matches or creates the virtual folder, then
  // opens the import queue pre-assigned to that folder.
  async function handleFolderDropped(dirEntry: FileSystemDirectoryEntry) {
    // Show a processing indicator in the drop hint area while we work
    setFolderImportState({
      isProcessing: true,
      folderName:   dirEntry.name,
      fileCount:    0,
      skippedCount: 0,
      folderId:     '',
    });

    const result = await processFolderDrop(dirEntry);

    if (!result) {
      // Supabase error — clear state (caller sees nothing change)
      setFolderImportState(null);
      return;
    }

    if (result.files.length === 0) {
      // No readable script files found — clear state
      setFolderImportState(null);
      return;
    }

    // If the folder was newly created, add it to the sidebar immediately
    // so the user sees it before the import queue even opens.
    const alreadyKnown = folders.some((f) => f.id === result.folder.id);
    if (!alreadyKnown) {
      setFolders((prev) =>
        [...prev, result.folder].sort((a, b) => a.name.localeCompare(b.name))
      );
    }

    // Update state so the banner and FileImportQueue receive the folder info
    setFolderImportState({
      isProcessing: false,
      folderName:   result.folder.name,
      fileCount:    result.files.length,
      skippedCount: result.skippedFilenames.length,
      folderId:     result.folder.id,
    });

    // Open the import queue — all files already have preAssignedFolderId set
    setImportQueue(result.files);
  }

  function handleImportComplete() {
    // After all files are saved, navigate to the folder they were saved into
    // (if this was a folder import) so the user can see the results immediately.
    const targetFolderId = folderImportState?.folderId ?? null;

    setImportQueue([]);
    setFolderImportState(null);
    router.refresh();

    if (targetFolderId) {
      setSelectedFolderId(targetFolderId);
      setActiveTab('All');
    }
  }

  // ── Script → folder assignment (drag ScriptCard onto FolderSidebar) ───
  async function handleScriptDropped(scriptId: string, targetFolderId: string) {
    // Update the script's folder_id in Supabase
    const { error } = await supabase
      .from('scripts')
      .update({ folder_id: targetFolderId })
      .eq('id', scriptId);

    if (!error) {
      // Refresh server data so the script's folder_id is up to date
      router.refresh();
    }
  }

  // ── ZIP download ──────────────────────────────────────────────────────
  async function handleDownloadZip() {
    if (!selectedFolderId) return;
    const folder = folders.find((f) => f.id === selectedFolderId);
    if (!folder) return;
    setIsZipping(true);
    await downloadFolderAsZip(folder, folders, initialScripts);
    setIsZipping(false);
  }

  const handleSearch = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  // ── Folder filter — drill-down model (feature 7-9/7-10) ──────────────
  // When a folder is selected, show ONLY scripts whose folder_id directly
  // matches that folder.  Scripts inside child folders are not included here —
  // they become visible after the user clicks into the child FolderCard.
  // "All Scripts" (selectedFolderId === null) returns the full script list.
  const folderFilteredScripts = useMemo(() => {
    if (selectedFolderId === null) return initialScripts;
    return initialScripts.filter((s) => s.folder_id === selectedFolderId);
  }, [selectedFolderId, initialScripts]);

  // ── Folders to show as cards in the content area (feature 7-9/7-10) ──
  // "All Scripts" view → show all root-level folders (parent_id = null)
  // Folder selected    → show its direct child folders
  // Sorted alphabetically in both cases.
  const visibleFolderCards = useMemo(() => {
    if (selectedFolderId === null) {
      return folders
        .filter((f) => f.parent_id === null)
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    return folders
      .filter((f) => f.parent_id === selectedFolderId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedFolderId, folders]);

  // ── Breadcrumb path for the selected folder ─────────────────────────
  // Walks parent_id up the tree to build an ordered array [root, ..., current].
  const folderBreadcrumb = useMemo(() => {
    if (selectedFolderId === null) return [];
    const map = new Map(folders.map((f) => [f.id, f]));
    const path: typeof folders = [];
    let current = map.get(selectedFolderId);
    while (current) {
      path.unshift(current);
      current = current.parent_id ? map.get(current.parent_id) : undefined;
    }
    return path;
  }, [selectedFolderId, folders]);

  // ── Tab-filtered all scripts (for sidebar counts) ───────────────────
  // All scripts matching the active Script Type tab, with NO folder filter.
  // This is the base used for sidebar badge counts and folder visibility.
  const tabFilteredAll = useMemo(() => {
    if (activeTab === 'All') return initialScripts;
    return initialScripts.filter((s) => s.script_type === activeTab);
  }, [activeTab, initialScripts]);

  // ── Script count per folder (for sidebar badges) ──────────────────────
  // Uses buildScriptCountByFolder so parent folder badges include scripts
  // from all descendant folders, not just directly assigned scripts.
  const scriptCountByFolder = useMemo(
    () => buildScriptCountByFolder(tabFilteredAll, folders),
    [tabFilteredAll, folders],
  );

  // ── Type tabs (step 2 — derived from folder-filtered set) ────────────
  // Only show tabs for types that exist within the current folder view.
  const tabs = useMemo(() => {
    const typesInData = Array.from(
      new Set(folderFilteredScripts.map((s) => s.script_type))
    ).sort() as ScriptType[];
    return ['All' as const, ...typesInData];
  }, [folderFilteredScripts]);

  // Count per tab (within the folder-filtered set)
  const countByType = useMemo(() => {
    const counts: Record<string, number> = { All: folderFilteredScripts.length };
    for (const s of folderFilteredScripts) {
      counts[s.script_type] = (counts[s.script_type] ?? 0) + 1;
    }
    return counts;
  }, [folderFilteredScripts]);

  // ── Search + tab filter (step 3) — scoped to the selected folder ──────
  const filteredScripts = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return folderFilteredScripts.filter((script) => {
      const matchesTab = activeTab === 'All' || script.script_type === activeTab;
      const matchesSearch =
        !term ||
        script.title.toLowerCase().includes(term) ||
        script.script_type.toLowerCase().includes(term) ||
        (script.purpose ?? '').toLowerCase().includes(term) ||
        (script.note ?? '').toLowerCase().includes(term) ||
        script.tags.some((tag) => tag.toLowerCase().includes(term));
      return matchesTab && matchesSearch;
    });
  }, [searchTerm, activeTab, folderFilteredScripts]);

  // ── Sort (step 4 — applied after folder/tab/search filters) ─────────
  const sortedScripts = useMemo(() => {
    return [...filteredScripts].sort((a, b) => {
      if (sortKey === 'name') {
        const cmp = a.title.localeCompare(b.title);
        return sortDir === 'asc' ? cmp : -cmp;
      } else {
        const ta = new Date(a.updated_at).getTime();
        const tb = new Date(b.updated_at).getTime();
        return sortDir === 'asc' ? ta - tb : tb - ta;
      }
    });
  }, [filteredScripts, sortKey, sortDir]);

  // ── Pagination (step 5 — after sort) ─────────────────────────────────
  const totalPages = Math.ceil(sortedScripts.length / pageSize) || 1;
  const displayedScripts = sortedScripts.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );

  // Reset to page 0 whenever any filter/sort/page-size changes
  useEffect(() => {
    setCurrentPage(0);
  }, [pageSize, sortKey, sortDir, searchTerm, activeTab, selectedFolderId]);

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  }

  // When folder selection changes, reset the type tab and search term so the
  // new folder's view starts clean.
  function handleSelectFolder(folderId: string | null) {
    setSelectedFolderId(folderId);
    setActiveTab('All');
    setSearchTerm('');
  }

  // ── Folder cards collapse state ──────────────────────────────────────────
  const [folderCardsCollapsed, setFolderCardsCollapsed] = useState(false);

  // ── Resizable sidebar ─────────────────────────────────────────────────────
  // sidebarWidth is stored as a percentage of the two-column container width.
  // The user drags the divider to resize. Clamped between 15% and 60%.
  // Persisted in localStorage so the position survives page reloads.
  // NOTE: lazy useState initializer doesn't work in Next.js because SSR returns
  // the default value and React reuses it during hydration, ignoring localStorage.
  // useEffect runs after hydration and correctly restores the saved value.
  const [sidebarWidth, setSidebarWidth] = useState(30);
  useEffect(() => {
    const stored = localStorage.getItem('sidebarWidth');
    if (stored === null) return;
    const parsed = Number(stored);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 60) {
      setSidebarWidth(parsed);
    }
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const isResizing = useRef(false);

  function handleDividerMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    isResizing.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!isResizing.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSidebarWidth(Math.min(60, Math.max(15, pct)));
    }
    function onMouseUp() {
      if (!isResizing.current) return;
      isResizing.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      // Persist the final width so the next page load restores it
      setSidebarWidth((w) => {
        localStorage.setItem('sidebarWidth', String(w));
        return w;
      });
    }
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  return (
    <DropZone onFilesDropped={handleFilesDropped} onFolderDropped={handleFolderDropped}>

      {/* File / folder import modal */}
      {importQueue.length > 0 && (
        <FileImportQueue
          queue={importQueue}
          onComplete={handleImportComplete}
          preAssignedFolderId={folderImportState?.folderId}
          preAssignedFolderName={folderImportState?.folderName}
        />
      )}

      {/* ── Script preview modal ─────────────────────────────────────────── */}
      {previewScript && (
        <ScriptPreviewModal
          script={previewScript}
          onClose={() => setPreviewScript(null)}
        />
      )}

      {/* ── Inline script creation modal ────────────────────────────────── */}
      {showScriptForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={() => setShowScriptForm(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">New Script</h2>
              <button
                onClick={() => setShowScriptForm(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
                title="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6">
              <ScriptForm
                initialValues={{
                  title: '',
                  script_type: 'T-SQL',
                  full_script: '',
                  task: '',
                  purpose: '',
                  note: '',
                  tags: [],
                  folder_id: formFolderId,
                }}
                availableFolders={folders}
                onSubmit={handleCreateScript}
                isSubmitting={isSubmittingScript}
                submitLabel="Save Script"
                onFolderCreated={(folder) => {
                  setFolders((prev) =>
                    [...prev, folder].sort((a, b) => a.name.localeCompare(b.name))
                  );
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Two-column layout with resizable divider ───────────────────── */}
      <div ref={containerRef} className="flex">

        {/* ── LEFT: Folder sidebar ────────────────────────────────────── */}
        <aside className="flex-shrink-0 min-w-0 flex flex-col rounded-2xl p-2 bg-accent-100/50 dark:bg-accent-950/50 backdrop-blur-sm" style={{ width: `${sidebarWidth}%` }}>
          <FolderSidebar
            folders={folders}
            selectedFolderId={selectedFolderId}
            scriptCountByFolder={scriptCountByFolder}
            totalScriptCount={tabFilteredAll.length}
            onSelectFolder={handleSelectFolder}
            onScriptDropped={handleScriptDropped}
            onFoldersChanged={setFolders}
            onCreateScript={handleOpenScriptForm}
          />

          {/* Drop zone hint — right beneath the folder list */}
          <div className="pt-3">
            {folderImportState?.isProcessing ? (
              <div className="border-2 border-dashed border-accent-300 rounded-xl py-3 px-3 text-center text-xs select-none bg-accent-50/50 backdrop-blur-sm">
                <p className="font-semibold text-accent-700 flex items-center justify-center gap-1.5">
                  <svg className="animate-spin w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Reading &ldquo;{folderImportState.folderName}&rdquo;&hellip;
                </p>
                <p className="text-xs mt-1 text-accent-500">Detecting script types&hellip;</p>
              </div>
            ) : folderImportState && !folderImportState.isProcessing ? (
              <div className="border border-accent-200 rounded-xl py-2.5 px-3 text-xs bg-accent-50/80 backdrop-blur-sm flex items-center gap-2 shadow-sm">
                <svg className="w-4 h-4 flex-shrink-0 text-accent-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                <span className="text-accent-900 min-w-0">
                  <span className="font-semibold truncate block">{folderImportState.folderName}</span>
                  {folderImportState.fileCount} script{folderImportState.fileCount !== 1 ? 's' : ''} ready
                  {folderImportState.skippedCount > 0 && (
                    <span className="text-slate-500 ml-1">({folderImportState.skippedCount} skipped)</span>
                  )}
                </span>
              </div>
            ) : (
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl py-3 px-3 text-center text-slate-400 dark:text-slate-500 text-xs select-none bg-slate-50/50 dark:bg-slate-800/50 backdrop-blur-sm hover:border-accent-300 dark:hover:border-accent-600 hover:bg-accent-50/30 dark:hover:bg-accent-900/20 transition-all">
                <p className="font-semibold text-slate-600 dark:text-slate-300">Drop files or folder to import</p>
                <p className="text-xs mt-1 text-slate-500 dark:text-slate-400">.sql .py .ps1 .sh .bash</p>
              </div>
            )}
          </div>
        </aside>

        {/* ── Drag handle ─────────────────────────────────────────────── */}
        <div
          onMouseDown={handleDividerMouseDown}
          className="flex-shrink-0 w-1 mx-1 flex items-center justify-center cursor-col-resize group"
          title="Drag to resize"
        >
          <div className="w-1 h-12 rounded-full bg-gradient-to-b from-slate-300 via-accent-400 to-slate-300 group-hover:from-accent-400 group-hover:to-accent-400 transition-all duration-300" />
        </div>

        {/* ── RIGHT: Script list content ──────────────────────────────── */}
        <div className="flex-1 min-w-0 rounded-2xl p-2 bg-accent-50/90 dark:bg-accent-950/40 backdrop-blur-sm">

          {/* ── Current folder breadcrumb ───────────────────────────────── */}
          <div className="flex items-center gap-1.5 mb-2 px-1 text-xs">
            <svg className="w-3.5 h-3.5 text-accent-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            {folderBreadcrumb.length === 0 ? (
              <span className="font-semibold text-slate-500 dark:text-slate-400">All Scripts</span>
            ) : (
              <>
                <button
                  onClick={() => handleSelectFolder(null)}
                  className="text-accent-600 dark:text-accent-400 hover:underline font-medium"
                >
                  All Scripts
                </button>
                {folderBreadcrumb.map((f, i) => (
                  <span key={f.id} className="flex items-center gap-1.5">
                    <svg className="w-3 h-3 text-slate-400 dark:text-slate-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                    {i < folderBreadcrumb.length - 1 ? (
                      <button
                        onClick={() => handleSelectFolder(f.id)}
                        className="text-accent-600 dark:text-accent-400 hover:underline font-medium"
                      >
                        {f.name}
                      </button>
                    ) : (
                      <span className="font-bold text-slate-700 dark:text-slate-200">{f.name}</span>
                    )}
                  </span>
                ))}
              </>
            )}
          </div>

          {/* Search bar + ZIP download button row */}
          <div className="mb-4 flex items-center gap-2">
            <div className="flex-1">
              <SearchBar key={selectedFolderId ?? 'all'} onSearch={handleSearch} />
            </div>
            {selectedFolderId && (
              <button
                onClick={handleDownloadZip}
                disabled={isZipping}
                title="Download all scripts in this folder as ZIP"
                className="flex items-center gap-1.5 flex-shrink-0 px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-accent-400 hover:text-accent-600 dark:hover:border-accent-500 dark:hover:text-accent-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isZipping ? (
                  <>
                    <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Zipping…
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    ZIP
                  </>
                )}
              </button>
            )}
          </div>

          {/* ── Child folder cards (feature 7-9/7-10) ──────────────────
              Shown when the selected folder has direct child folders.
              Each FolderCard navigates into that child folder on click.
              Hidden in "All Scripts" view (directChildFolders is empty). */}
          {visibleFolderCards.length > 0 && (
            <div className="mb-5">
              <button
                onClick={() => setFolderCardsCollapsed((v) => !v)}
                className="w-full text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 px-1 flex items-center gap-1.5 hover:text-accent-600 dark:hover:text-accent-400 transition-colors"
              >
                <svg className="w-3.5 h-3.5 text-accent-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                {selectedFolderId === null ? 'Folders' : 'Sub-folders'}
                <span className="ml-auto text-slate-400 dark:text-slate-500">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d={folderCardsCollapsed ? 'M9 5l7 7-7 7' : 'M19 9l-7 7-7-7'} />
                  </svg>
                </span>
              </button>
              {!folderCardsCollapsed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {visibleFolderCards.map((folder) => (
                    <FolderCard
                      key={folder.id}
                      folder={folder}
                      scriptCount={scriptCountByFolder[folder.id] ?? 0}
                      onClick={() => handleSelectFolder(folder.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Script-type tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200/60 dark:border-slate-700/60 mb-5 overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`
                    flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap
                    border-b-2 transition-all duration-200 rounded-t-xl
                    ${isActive
                      ? 'border-accent-600 text-accent-600 bg-accent-50/30 dark:text-accent-400 dark:bg-accent-900/20 dark:border-accent-500'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }
                  `}
                >
                  {tab}
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold
                    ${isActive ? 'bg-accent-100 text-accent-700 dark:bg-accent-900/60 dark:text-accent-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}
                  `}>
                    {countByType[tab] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sort control bar */}
          <div className="flex items-center gap-2 mb-4">
            <button
              onClick={() => handleSort('name')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 border
                ${sortKey === 'name'
                  ? 'bg-accent-100 text-accent-700 border-accent-300 dark:bg-accent-900/50 dark:text-accent-300 dark:border-accent-700'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-accent-300 hover:text-accent-600 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 dark:hover:border-accent-600'
                }`}
            >
              Name
              {sortKey === 'name' && (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                    d={sortDir === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                </svg>
              )}
            </button>

            <button
              onClick={() => handleSort('updated_at')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 border
                ${sortKey === 'updated_at'
                  ? 'bg-accent-100 text-accent-700 border-accent-300 dark:bg-accent-900/50 dark:text-accent-300 dark:border-accent-700'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-accent-300 hover:text-accent-600 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 dark:hover:border-accent-600'
                }`}
            >
              Updated
              {sortKey === 'updated_at' && (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                    d={sortDir === 'asc' ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                </svg>
              )}
            </button>

            {/* Page-size dropdown */}
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Show</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value) as PageSize)}
                className="text-xs border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-accent-400 focus:ring-1 focus:ring-accent-500/20 cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Script cards */}
          {sortedScripts.length === 0 ? (
            <div className="text-center py-16 text-slate-500 dark:text-slate-400">
              {folderFilteredScripts.length === 0 ? (
                <>
                  <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 rounded-2xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-slate-400 dark:text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {selectedFolderId ? 'No scripts in this folder' : 'No scripts yet'}
                  </p>
                  <p className="text-sm mt-2 text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {selectedFolderId && visibleFolderCards.length > 0
                      ? 'Scripts are in the sub-folders above. Drag a script here to add one directly.'
                      : selectedFolderId
                      ? 'Drag a script card onto this folder to add scripts here.'
                      : 'Click "+ Add Script" to save your first script.'}
                  </p>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-slate-400 dark:text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <p className="font-semibold text-slate-700 dark:text-slate-300">No results found</p>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {displayedScripts.map((script) => (
                <ScriptCard key={script.id} script={script} onPreview={setPreviewScript} />
              ))}
            </div>
          )}

          {/* Pagination bar — only shown when there are multiple pages */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-5">
              <button
                onClick={() => setCurrentPage((p) => p - 1)}
                disabled={currentPage === 0}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-accent-400 hover:text-accent-600 dark:hover:border-accent-500 dark:hover:text-accent-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Prev
              </button>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Page {currentPage + 1} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => p + 1)}
                disabled={currentPage >= totalPages - 1}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-accent-400 hover:text-accent-600 dark:hover:border-accent-500 dark:hover:text-accent-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          )}

          {/* Result count */}
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-4 text-center bg-slate-50/60 dark:bg-slate-800/60 inline-block px-4 py-2 rounded-full">
            {sortedScripts.length > pageSize
              ? `Showing ${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, sortedScripts.length)} of ${sortedScripts.length} scripts`
              : `${sortedScripts.length} script${sortedScripts.length !== 1 ? 's' : ''}`}
            {activeTab !== 'All' && ` in ${activeTab}`}
            {searchTerm && ` matching "${searchTerm}"`}
          </p>

        </div>
      </div>

    </DropZone>
  );
}

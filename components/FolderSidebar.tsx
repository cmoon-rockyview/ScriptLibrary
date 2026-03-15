/**
 * components/FolderSidebar.tsx
 *
 * A sidebar panel that shows the user's virtual folders as a two-level tree
 * and allows them to:
 *   - Switch between "All Scripts" and a specific folder view
 *   - Create a new root folder (inline input — no modal)
 *   - Create a child folder under a root folder (click "+" icon on a folder row)
 *   - Rename a folder (inline input — pencil icon)
 *   - Delete a folder (inline confirmation — with option to also delete scripts
 *     and/or sub-folders)
 *   - Drag a ScriptCard onto a folder to assign the script to that folder
 *   - Drag a folder's grip handle onto another root folder to make it a child
 *   - Move a child folder back to root level (up-arrow icon)
 *   - Collapse/expand a root folder to show or hide its children
 *
 * Drag-and-drop disambiguation:
 *   - ScriptCard drag  → dataTransfer key: 'text/plain'         → assigns script to folder
 *   - Folder drag      → dataTransfer key: 'application/x-folder-id' → moves folder hierarchy
 *
 * MVP depth limit: 2 levels (root → child).  The data model supports more,
 * but the UI only allows creating/moving into one level of nesting.
 *
 * This is a Client Component because it manages interactive state and calls Supabase.
 */

'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { buildFolderTree, flattenTree, getDescendantIds } from '@/lib/folderTree';
import type { Folder } from '@/types/script';

// The three options shown in the delete confirmation prompt.
// 'folder-scripts-and-children' only appears when the folder has sub-folders.
type DeleteOption = 'folder-only' | 'folder-and-scripts' | 'folder-scripts-and-children';

interface FolderSidebarProps {
  /** Flat list of active (non-deleted) folders fetched from Supabase */
  folders: Folder[];

  /** The currently selected folder UUID, or null for "All Scripts" */
  selectedFolderId: string | null;

  /** Script count per folder — already rolls up child counts (computed by ScriptList) */
  scriptCountByFolder: Record<string, number>;

  /** Total script count for the "All Scripts" row (respects active type tab) */
  totalScriptCount: number;

  /** Called when the user clicks a folder name or "All Scripts" */
  onSelectFolder: (folderId: string | null) => void;

  /** Called when a ScriptCard is dropped onto a folder */
  onScriptDropped: (scriptId: string, targetFolderId: string) => void;

  /** Called after any folder CRUD (create/rename/delete/move) with the updated list */
  onFoldersChanged: (updatedFolders: Folder[]) => void;

  /** Called when user clicks "+" icon on active folder to create new script */
  onCreateScript?: (folderId: string | null) => void;
}

export default function FolderSidebar({
  folders,
  selectedFolderId,
  scriptCountByFolder,
  totalScriptCount,
  onSelectFolder,
  onScriptDropped,
  onFoldersChanged,
  onCreateScript,
}: FolderSidebarProps) {

  // ── Folder search state (feature 7-11) ──────────────────────────────────
  // Must be declared before visibleFolderIds useMemo that depends on it.
  const [folderSearch, setFolderSearch] = useState('');

  // ── Tree structure (derived — no state needed) ──────────────────────────
  // Build the nested tree then flatten it into a depth-first list for rendering.
  const flatNodes = useMemo(
    () => flattenTree(buildFolderTree(folders)),
    [folders],
  );

  // ── Folder map — used by the ancestor-aware collapse guard ───────────────
  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  // ── Folder search filter (feature 7-11) ──────────────────────────────────
  // Returns:
  //   null        — search is empty; show all folders (no filter active)
  //   Set (empty) — term matched nothing
  //   Set (ids)   — IDs of matching folders plus all their ancestors
  //
  // Ancestors are always included so a child match is shown in tree context.
  const visibleFolderIds = useMemo(() => {
    const term = folderSearch.trim().toLowerCase();
    if (!term) return null;

    // Step 1: folders whose name contains the term
    const matchingIds = new Set(
      folders
        .filter((f) => f.name.toLowerCase().includes(term))
        .map((f) => f.id),
    );

    if (matchingIds.size === 0) return new Set<string>();

    // Step 2: walk parent_id chain for each match and collect ancestors
    const folderMap = new Map(folders.map((f) => [f.id, f]));
    const visibleIds = new Set(matchingIds);

    for (const id of matchingIds) {
      let current = folderMap.get(id);
      while (current?.parent_id) {
        visibleIds.add(current.parent_id);
        current = folderMap.get(current.parent_id);
      }
    }

    return visibleIds;
  }, [folderSearch, folders]);

  // ── Drag-over highlight state ────────────────────────────────────────────
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  // ── Folder-move drag state ───────────────────────────────────────────────
  // Tracks which folder is being dragged via its grip handle.
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);

  // ── Create folder state ──────────────────────────────────────────────────
  const [showNewInput, setShowNewInput] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // null  = creating a root folder  (via "+ New Folder" button at the bottom)
  // string = creating a child folder (via "+" icon on a root folder row)
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const newInputRef = useRef<HTMLInputElement>(null);

  // ── Rename state ─────────────────────────────────────────────────────────
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // ── Delete confirmation state ─────────────────────────────────────────────
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [deleteOption, setDeleteOption] = useState<DeleteOption>('folder-only');

  // ── Collapse/expand state ─────────────────────────────────────────────────
  // A Set of folder IDs that are currently collapsed.  Only root folders can be
  // collapsed (child folders have no children in the MVP 2-level tree).
  // Initialized with all folders that have children so they start collapsed.
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(
    () => new Set(folders.filter((f) => folders.some((c) => c.parent_id === f.id)).map((f) => f.id)),
  );

  // ── Auto-expand selected folder + ancestors when selection changes ────────
  useEffect(() => {
    if (!selectedFolderId) return;

    const toExpand = new Set<string>();
    toExpand.add(selectedFolderId);

    let current = folderMap.get(selectedFolderId);
    while (current?.parent_id) {
      toExpand.add(current.parent_id);
      current = folderMap.get(current.parent_id);
    }

    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      toExpand.forEach((id) => next.delete(id));
      return next;
    });
  }, [selectedFolderId]); // eslint-disable-line react-hooks/exhaustive-deps


  // ─────────────────────────────────────────────────────────────────────────
  // Drag handlers — each folder row is a drop target for BOTH script and
  // folder-move drags
  // ─────────────────────────────────────────────────────────────────────────

  function handleDragOver(e: React.DragEvent, folderId: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverFolderId(folderId);
  }

  function handleDragLeave() {
    setDragOverFolderId(null);
  }

  async function handleDrop(e: React.DragEvent, targetFolderId: string) {
    e.preventDefault();
    setDragOverFolderId(null);

    // Determine which kind of drag this is by checking the MIME type key.
    const folderIdBeingMoved = e.dataTransfer.getData('application/x-folder-id');
    const scriptId = e.dataTransfer.getData('text/plain');

    if (folderIdBeingMoved) {
      // Folder-move drag: reorder the folder hierarchy
      await handleMoveFolder(folderIdBeingMoved, targetFolderId);
    } else if (scriptId) {
      // Script-assign drag: existing behaviour
      onScriptDropped(scriptId, targetFolderId);
    }
  }

  // ── Folder grip drag handlers ─────────────────────────────────────────────

  function handleFolderDragStart(e: React.DragEvent, folderId: string) {
    e.dataTransfer.setData('application/x-folder-id', folderId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingFolderId(folderId);
  }

  function handleFolderDragEnd() {
    setDraggingFolderId(null);
    setDragOverFolderId(null);
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Folder move (drag folder onto another folder)
  // ─────────────────────────────────────────────────────────────────────────

  async function handleMoveFolder(folderId: string, newParentId: string) {
    // Guard 1: Cannot move a folder onto itself
    if (folderId === newParentId) return;

    // Guard 2: Cannot move a folder under one of its own descendants (circular ref)
    const descendantIds = getDescendantIds(folderId, folders);
    if (descendantIds.includes(newParentId)) return;

    // Guard 3: Target may be depth-0 or depth-1 (resulting depth ≤ 2).
    const targetFolder = folders.find((f) => f.id === newParentId);
    if (!targetFolder) return;
    const targetDepth = targetFolder.parent_id === null ? 0 : 1;
    if (targetDepth > 1) return;

    // Guard 4: Block depth-3+ — source with children cannot move under a depth-1 target.
    const sourceHasChildren = folders.some((f) => f.parent_id === folderId);
    if (sourceHasChildren && targetDepth >= 1) return;

    const { error } = await supabase
      .from('folders')
      .update({ parent_id: newParentId })
      .eq('id', folderId);

    if (!error) {
      onFoldersChanged(
        folders.map((f) => (f.id === folderId ? { ...f, parent_id: newParentId } : f)),
      );
    }
  }

  async function handleMoveToRoot(folderId: string) {
    const { error } = await supabase
      .from('folders')
      .update({ parent_id: null })
      .eq('id', folderId);

    if (!error) {
      onFoldersChanged(
        folders.map((f) => (f.id === folderId ? { ...f, parent_id: null } : f)),
      );
    }
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Create folder
  // ─────────────────────────────────────────────────────────────────────────

  function handleShowNewRootInput() {
    setNewFolderParentId(null);
    setShowNewInput(true);
    setNewFolderName('');
    setCreateError(null);
    setTimeout(() => newInputRef.current?.focus(), 0);
  }

  function handleShowChildInput(parentFolderId: string) {
    setNewFolderParentId(parentFolderId);
    setShowNewInput(true);
    setNewFolderName('');
    setCreateError(null);
    // Auto-expand the parent so the user sees the new child appear in context
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      next.delete(parentFolderId);
      return next;
    });
    setTimeout(() => newInputRef.current?.focus(), 0);
  }

  async function handleCreateFolder() {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setShowNewInput(false);
      setNewFolderParentId(null);
      return;
    }

    setIsCreating(true);
    setCreateError(null);

    // Fetch the current user so we can record their ID (for RLS) and email (for display).
    const { data: { user } } = await supabase.auth.getUser();

    // Capture parent ID NOW (before any awaits that might trigger re-renders)
    const parentId = newFolderParentId;

    const { data, error } = await supabase
      .from('folders')
      .insert({
        name:       trimmed,
        user_id:    user?.id    ?? null,     // RLS: ties this folder to the creating user
        created_by: user?.email ?? 'unknown',
        parent_id:  parentId,
      })
      .select('*')
      .single();

    if (error) {
      console.error('Failed to create folder:', error);
      setCreateError(error.message);
      setIsCreating(false);
      return;
    }

    if (data) {
      const updated = [...folders, data as Folder].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      onFoldersChanged(updated);
    } else {
      // INSERT succeeded but RETURNING returned nothing (RLS edge-case).
      // Refetch the full folder list so the new folder is visible.
      const { data: refreshed } = await supabase
        .from('folders')
        .select('*')
        .eq('is_deleted', false)
        .order('name');
      if (refreshed) onFoldersChanged(refreshed as Folder[]);
    }

    setIsCreating(false);
    setShowNewInput(false);
    setNewFolderName('');
    setNewFolderParentId(null);
  }

  function handleNewInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleCreateFolder();
    if (e.key === 'Escape') {
      setShowNewInput(false);
      setNewFolderName('');
      setNewFolderParentId(null);
      setCreateError(null);
    }
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Rename folder
  // ─────────────────────────────────────────────────────────────────────────

  function startEditing(folder: Folder) {
    setEditingFolderId(folder.id);
    setEditingName(folder.name);
    setDeletingFolderId(null);
  }

  async function confirmRename(folderId: string) {
    const trimmed = editingName.trim();
    if (!trimmed) { setEditingFolderId(null); return; }

    const { error } = await supabase
      .from('folders')
      .update({ name: trimmed })
      .eq('id', folderId);

    if (!error) {
      onFoldersChanged(
        folders
          .map((f) => (f.id === folderId ? { ...f, name: trimmed } : f))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    }
    setEditingFolderId(null);
  }

  function handleRenameKeyDown(e: React.KeyboardEvent, folderId: string) {
    if (e.key === 'Enter') confirmRename(folderId);
    if (e.key === 'Escape') setEditingFolderId(null);
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Delete folder (with extended options when the folder has sub-folders)
  // ─────────────────────────────────────────────────────────────────────────

  function handleDeleteOption(option: DeleteOption) {
    setDeleteOption(option);
    executeDelete(deletingFolderId!, option);
  }

  async function executeDelete(folderId: string, option: DeleteOption) {
    // Collect IDs before any DB changes (local state is still intact here)
    const descendantIds = getDescendantIds(folderId, folders);
    const directChildIds = folders
      .filter((f) => f.parent_id === folderId)
      .map((f) => f.id);

    // Step 1: Always soft-delete the target folder itself
    await supabase.from('folders').update({ is_deleted: true }).eq('id', folderId);

    // Step 2: Delete scripts in the target folder if requested
    if (option === 'folder-and-scripts' || option === 'folder-scripts-and-children') {
      await supabase.from('scripts').update({ is_deleted: true }).eq('folder_id', folderId);
    }

    // Step 3: Handle descendants
    if (option === 'folder-scripts-and-children' && descendantIds.length > 0) {
      // Cascade: soft-delete all descendant folders AND their scripts
      await supabase.from('folders').update({ is_deleted: true }).in('id', descendantIds);
      await supabase.from('scripts').update({ is_deleted: true }).in('folder_id', descendantIds);
    } else if (directChildIds.length > 0) {
      // Orphan handling: direct children move up to root level
      await supabase.from('folders').update({ parent_id: null }).in('id', directChildIds);
    }

    // Step 4: Update local state to match
    const idsToRemove = new Set([folderId]);
    if (option === 'folder-scripts-and-children') {
      descendantIds.forEach((id) => idsToRemove.add(id));
    }

    const updatedFolders = folders
      .filter((f) => !idsToRemove.has(f.id))
      .map((f) =>
        // Children that survived move to root
        directChildIds.includes(f.id) && option !== 'folder-scripts-and-children'
          ? { ...f, parent_id: null }
          : f,
      );

    onFoldersChanged(updatedFolders);

    // If the user was viewing a folder that was just deleted, fall back to "All Scripts"
    if (selectedFolderId && idsToRemove.has(selectedFolderId)) {
      onSelectFolder(null);
    }

    setDeletingFolderId(null);
    setDeleteOption('folder-only');
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Collapse / expand
  // ─────────────────────────────────────────────────────────────────────────

  function toggleCollapse(folderId: string) {
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }

  // ── Collapse / Expand All (extended to all depths by child-folder-collapse) ──
  const foldersWithChildren = folders.filter(
    (f) => folders.some((c) => c.parent_id === f.id)
  );

  const allCollapsed =
    foldersWithChildren.length > 0 &&
    foldersWithChildren.every((f) => collapsedFolderIds.has(f.id));

  function handleToggleCollapseAll() {
    if (allCollapsed) {
      setCollapsedFolderIds(new Set());
    } else {
      setCollapsedFolderIds(new Set(foldersWithChildren.map((f) => f.id)));
    }
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-0.5">

      {/* ── Section heading + Collapse/Expand All toggle ─────────────── */}
      <div className="flex items-center justify-between px-2 mb-2">
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <svg className="w-4 h-4 text-accent-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
          </svg>
          Folders
        </p>
        {foldersWithChildren.length > 0 && (
          <button
            onClick={handleToggleCollapseAll}
            className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-accent-600 dark:hover:text-accent-400 transition-colors px-2 py-1 rounded-lg hover:bg-accent-50 dark:hover:bg-accent-900/30"
            title={allCollapsed ? 'Expand all folders' : 'Collapse all folders'}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
        )}
      </div>

      {/* ── Folder search input (feature 7-11) ──────────────────────────
          Filters the folder tree in real-time by folder name.
          Hidden when there are no folders.                           */}
      {folders.length > 0 && (
        <div className="relative mb-2 group">
          <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
            <svg className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-accent-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            value={folderSearch}
            onChange={(e) => setFolderSearch(e.target.value)}
            placeholder="Search folders…"
            className="w-full text-xs border border-slate-200 dark:border-slate-700 rounded-xl py-2 pl-8 pr-7 focus:outline-none focus:border-accent-400 focus:ring-1 focus:ring-accent-500/20 bg-slate-50/80 dark:bg-slate-800/80 backdrop-blur-sm placeholder-slate-400 dark:placeholder-slate-500 text-slate-900 dark:text-slate-200 transition-all"
          />
          {/* Clear button — only visible when the input is non-empty */}
          {folderSearch && (
            <button
              type="button"
              onClick={() => setFolderSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-base leading-none"
              title="Clear search"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* ── "All Scripts" row ─────────────────────────────────────────── */}
      <button
        onClick={() => onSelectFolder(null)}
        className={`flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-sm transition-all ${
          selectedFolderId === null
            ? 'bg-gradient-to-r from-accent-600 to-accent-600 text-white font-semibold shadow-md shadow-accent-500/25'
            : 'text-slate-700 dark:text-slate-300 hover:bg-accent-50 dark:hover:bg-accent-900/30 hover:text-accent-700 dark:hover:text-accent-400'
        }`}
      >
        <span className="flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          All Scripts
        </span>
        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
          selectedFolderId === null ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
        }`}>
          {totalScriptCount}
        </span>
      </button>

      {/* ── Divider ───────────────────────────────────────────────────── */}
      {flatNodes.length > 0 && (
        <div className="border-t border-slate-200 dark:border-slate-700 my-1" />
      )}

      {/* ── No-results message (search active, nothing matched) ──────── */}
      {visibleFolderIds !== null && visibleFolderIds.size === 0 && (
        <p className="text-xs text-slate-400 dark:text-slate-500 px-2 py-1 italic">
          No folders match &ldquo;{folderSearch.trim()}&rdquo;
        </p>
      )}

      {/* ── Folder tree ───────────────────────────────────────────────── */}
      {flatNodes.map((node) => {

        // Guard 1: when search is active, hide nodes not in the visible set
        if (visibleFolderIds !== null && !visibleFolderIds.has(node.id)) {
          return null;
        }

        // Guard 2: skip nodes whose any ancestor is collapsed — but NOT during search
        // (during search, ancestors are force-shown so matching children are visible)
        if (!folderSearch.trim() && node.depth > 0 && node.parent_id) {
          let ancestor = folderMap.get(node.parent_id);
          while (ancestor) {
            if (collapsedFolderIds.has(ancestor.id)) return null;
            ancestor = ancestor.parent_id ? folderMap.get(ancestor.parent_id) : undefined;
          }
        }

        const isSelected   = selectedFolderId === node.id;
        const isDragTarget = dragOverFolderId === node.id;
        const isEditing    = editingFolderId === node.id;
        const isDeleting   = deletingFolderId === node.id;
        const count        = scriptCountByFolder[node.id] ?? 0;
        const hasChildren  = node.children.length > 0;
        const isCollapsed  = collapsedFolderIds.has(node.id);

        // Indentation: 12px per depth level
        const indentStyle = { paddingLeft: `${node.depth * 12}px` };

        return (
          <div key={node.id}>

            {/* ── Folder row (drop target) ───────────────────────────── */}
            <div
              style={indentStyle}
              onDragOver={(e) => handleDragOver(e, node.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, node.id)}
              className={`group rounded-xl transition-all ${
                isDragTarget
                  ? 'bg-accent-100 dark:bg-accent-900/40 ring-2 ring-accent-400 shadow-lg shadow-accent-500/20'
                  : isSelected
                  ? 'bg-gradient-to-r from-accent-600 to-accent-600 shadow-md shadow-accent-500/25'
                  : 'hover:bg-accent-50 dark:hover:bg-accent-900/30'
              }`}
            >
              {isEditing ? (
                /* ── Inline rename input ──────────────────────────────── */
                <div className="flex items-center gap-1 px-2 py-1">
                  <input
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => handleRenameKeyDown(e, node.id)}
                    className="flex-1 text-sm border border-accent-400 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-accent-500/20 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200"
                  />
                  <button
                    onClick={() => confirmRename(node.id)}
                    className="text-accent-600 hover:text-accent-800 text-xs font-semibold px-1.5 py-0.5 rounded hover:bg-accent-50 transition-colors"
                    title="Save"
                  >✓</button>
                  <button
                    onClick={() => setEditingFolderId(null)}
                    className="text-slate-400 hover:text-slate-600 text-xs px-1.5 py-0.5 rounded hover:bg-slate-100 transition-colors"
                    title="Cancel"
                  >✗</button>
                </div>

              ) : isDeleting ? (
                /* ── Inline delete confirmation ───────────────────────── */
                <div className="flex flex-col gap-1.5 px-2 py-1.5">
                  <span className="text-xs font-semibold text-rose-600">
                    Delete &ldquo;{node.name}&rdquo;?
                    {hasChildren && (
                      <span className="block text-slate-400 dark:text-slate-500 font-normal mt-0.5">
                        This folder has sub-folders.
                      </span>
                    )}
                  </span>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => handleDeleteOption('folder-only')}
                      className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg border bg-accent-50 dark:bg-accent-950/40 border-accent-300 dark:border-accent-700 text-accent-700 dark:text-accent-300 hover:bg-accent-100 dark:hover:bg-accent-900/40 text-left transition-colors"
                    >
                      {hasChildren ? 'Folder only (sub-folders → root)' : 'Delete folder only'}
                    </button>
                    <button
                      onClick={() => handleDeleteOption('folder-and-scripts')}
                      className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-800 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 text-left transition-colors"
                    >
                      Delete folder + scripts
                    </button>
                    {hasChildren && (
                      <button
                        onClick={() => handleDeleteOption('folder-scripts-and-children')}
                        className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-800 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 text-left transition-colors"
                      >
                        Delete everything (incl. sub-folders)
                      </button>
                    )}
                    <button
                      onClick={() => setDeletingFolderId(null)}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-left px-1 mt-0.5 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

              ) : (
                /* ── Normal folder row ────────────────────────────────── */
                <div className="flex items-center gap-1 px-2 py-1.5">

                  {/* Grip handle — drag to move this folder under another folder */}
                  <div
                    draggable
                    onDragStart={(e) => handleFolderDragStart(e, node.id)}
                    onDragEnd={handleFolderDragEnd}
                    className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-accent-500 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-all"
                    title="Drag to move folder"
                  >
                    {/* Six-dot grip icon */}
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <circle cx="7" cy="4"  r="2" />
                      <circle cx="7" cy="10" r="2" />
                      <circle cx="7" cy="16" r="2" />
                      <circle cx="13" cy="4"  r="2" />
                      <circle cx="13" cy="10" r="2" />
                      <circle cx="13" cy="16" r="2" />
                    </svg>
                  </div>

                  {/* Collapse toggle — only shown for folders that have children */}
                  {hasChildren ? (
                    <button
                      onClick={() => toggleCollapse(node.id)}
                      className={`flex-shrink-0 ${isSelected ? 'text-white/60 hover:text-white' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}
                      title={isCollapsed ? 'Expand' : 'Collapse'}
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d={isCollapsed ? 'M9 5l7 7-7 7' : 'M19 9l-7 7-7-7'}
                        />
                      </svg>
                    </button>
                  ) : (
                    /* Spacer keeps the folder name aligned with siblings that have a toggle */
                    <span className="w-3 flex-shrink-0" />
                  )}

                  {/* Folder name — click to select */}
                  <button
                    onClick={() => onSelectFolder(node.id)}
                    className={`flex-1 text-left text-sm truncate ${
                      isSelected ? 'text-white font-semibold' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {node.name}
                  </button>

                  {/* Script count badge */}
                  <span className={`text-xs px-2 py-0.5 rounded-full flex-shrink-0 font-semibold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>
                    {count}
                  </span>

                  {/* New Script shortcut — visible when folder is selected */}
                  {isSelected && onCreateScript && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onCreateScript(node.id); }}
                      className="flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex-shrink-0"
                      title="New script in this folder"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      New
                    </button>
                  )}

                  {/* ── Action icons (visible on hover / when selected) ── */}
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">

                    {/* Rename */}
                    <button
                      onClick={() => startEditing(node)}
                      className="p-1 text-slate-400 dark:text-slate-500 hover:text-accent-600 dark:hover:text-accent-400 rounded-lg hover:bg-accent-50 dark:hover:bg-accent-900/30 transition-colors"
                      title="Rename folder"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>

                    {/* Add sub-folder — shown on depth-0 and depth-1 folders (3-level cap) */}
                    {node.depth < 2 && (
                      <button
                        onClick={() => handleShowChildInput(node.id)}
                        className="p-1 text-slate-400 dark:text-slate-500 hover:text-accent-600 dark:hover:text-accent-400 rounded-lg hover:bg-accent-50 dark:hover:bg-accent-900/30 transition-colors"
                        title="Add sub-folder"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                      </button>
                    )}

                    {/* Move to root — only shown on child folders (depth > 0) */}
                    {node.depth > 0 && (
                      <button
                        onClick={() => handleMoveToRoot(node.id)}
                        className="p-1 text-slate-400 dark:text-slate-500 hover:text-accent-600 dark:hover:text-accent-400 rounded-lg hover:bg-accent-50 dark:hover:bg-accent-900/30 transition-colors"
                        title="Move to root level"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M5 10l7-7m0 0l7 7m-7-7v18" />
                        </svg>
                      </button>
                    )}

                    {/* Delete */}
                    <button
                      onClick={() => { setDeletingFolderId(node.id); setEditingFolderId(null); }}
                      className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                      title="Delete folder"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>

                  </div>
                </div>
              )}
            </div>

            {/* ── Inline child-folder input (appears right after the parent row) ── */}
            {showNewInput && newFolderParentId === node.id && (
              <div style={{ paddingLeft: `${(node.depth + 1) * 12 + 8}px` }} className="pr-2 py-1">
                <div className="flex items-center gap-1">
                  <input
                    ref={newInputRef}
                    value={newFolderName}
                    onChange={(e) => { setNewFolderName(e.target.value); setCreateError(null); }}
                    onKeyDown={handleNewInputKeyDown}
                    placeholder="Sub-folder name…"
                    className={`flex-1 text-sm border rounded px-1.5 py-0.5 focus:outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200 ${createError ? 'border-rose-400' : 'border-accent-400'}`}
                    disabled={isCreating}
                  />
                  <button
                    onClick={handleCreateFolder}
                    disabled={isCreating}
                    className="text-accent-600 hover:text-accent-800 text-xs font-medium disabled:opacity-50"
                    title="Create"
                  >✓</button>
                  <button
                    onClick={() => { setShowNewInput(false); setNewFolderName(''); setNewFolderParentId(null); setCreateError(null); }}
                    className="text-slate-400 hover:text-slate-600 text-xs"
                    title="Cancel"
                  >✗</button>
                </div>
                {createError && (
                  <p className="text-xs text-rose-500 mt-0.5">{createError}</p>
                )}
              </div>
            )}

          </div>
        );
      })}

      {/* ── Root-level new folder inline input ────────────────────────── */}
      {showNewInput && newFolderParentId === null && (
        <div className="px-2 py-1 mt-1">
          <div className="flex items-center gap-1">
            <input
              ref={newInputRef}
              value={newFolderName}
              onChange={(e) => { setNewFolderName(e.target.value); setCreateError(null); }}
              onKeyDown={handleNewInputKeyDown}
              placeholder="Folder name…"
              className={`flex-1 text-sm border rounded px-1.5 py-0.5 focus:outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200 ${createError ? 'border-rose-400' : 'border-accent-400'}`}
              disabled={isCreating}
            />
            <button
              onClick={handleCreateFolder}
              disabled={isCreating}
              className="text-accent-600 hover:text-accent-800 text-xs font-medium disabled:opacity-50"
              title="Create"
            >✓</button>
            <button
              onClick={() => { setShowNewInput(false); setNewFolderName(''); setNewFolderParentId(null); setCreateError(null); }}
              className="text-slate-400 hover:text-slate-600 text-xs"
              title="Cancel"
            >✗</button>
          </div>
          {createError && (
            <p className="text-xs text-rose-500 mt-0.5">{createError}</p>
          )}
        </div>
      )}

      {/* ── "New Folder" button ────────────────────────────────────────── */}
      {!showNewInput && (
        <button
          onClick={handleShowNewRootInput}
          className="flex items-center gap-1.5 w-full px-2 py-2 mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-accent-600 dark:hover:text-accent-400 hover:bg-accent-50 dark:hover:bg-accent-900/30 rounded-xl transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Folder
        </button>
      )}

    </div>
  );
}

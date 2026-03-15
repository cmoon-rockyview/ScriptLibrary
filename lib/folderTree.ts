/**
 * lib/folderTree.ts
 *
 * Pure utility functions for building and traversing the folder tree on the client side.
 * All functions work on the flat Folder[] array fetched from Supabase — no extra DB calls.
 *
 * Four exported functions:
 *   buildFolderTree          — flat Folder[] → nested FolderNode[] tree
 *   flattenTree              — FolderNode[] tree → depth-first flat list (for rendering)
 *   getDescendantIds         — returns all descendant folder IDs for a given folder
 *   buildScriptCountByFolder — counts scripts per folder, rolling up child counts to parents
 */

import type { Folder, FolderNode, Script } from '@/types/script';


// ─────────────────────────────────────────────────────────────────────────────
// buildFolderTree
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts a flat array of Folder objects (as returned by Supabase) into a
 * nested FolderNode tree, sorted alphabetically within each level.
 *
 * Algorithm: two-pass
 *   Pass 1 — build an id→node map so we can look up parents in O(1).
 *   Pass 2 — link each node to its parent's children array; collect root nodes.
 *   BFS    — assign correct depth values level-by-level from roots down.
 *
 * Folders whose parent_id points to a non-existent folder are treated as roots
 * (orphan protection — should not happen in practice).
 */
export function buildFolderTree(folders: Folder[]): FolderNode[] {
  // Pass 1: create id → FolderNode map (depth starts at 0; corrected by BFS below)
  const nodeMap = new Map<string, FolderNode>();
  for (const folder of folders) {
    nodeMap.set(folder.id, { ...folder, children: [], depth: 0 });
  }

  // Pass 2: link children to parents; collect roots
  const roots: FolderNode[] = [];
  for (const node of Array.from(nodeMap.values())) {
    if (node.parent_id && nodeMap.has(node.parent_id)) {
      nodeMap.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  // BFS: assign correct depth values (cannot rely on map iteration order for this)
  const queue: Array<{ node: FolderNode; depth: number }> = roots.map((n) => ({
    node: n,
    depth: 0,
  }));
  while (queue.length > 0) {
    const { node, depth } = queue.shift()!;
    node.depth = depth;
    for (const child of node.children) {
      queue.push({ node: child, depth: depth + 1 });
    }
  }

  // Sort alphabetically within every level of the tree
  return sortNodes(roots);
}

/** Recursively sorts a node list and all children alphabetically by name. */
function sortNodes(nodes: FolderNode[]): FolderNode[] {
  nodes.sort((a, b) => a.name.localeCompare(b.name));
  for (const node of nodes) {
    sortNodes(node.children);
  }
  return nodes;
}


// ─────────────────────────────────────────────────────────────────────────────
// flattenTree
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts a FolderNode tree into a depth-first flat list.
 * The order mirrors how the tree would be rendered top-to-bottom:
 *   Root A → Child A1 → Child A2 → Root B → …
 *
 * Used by FolderSidebar to render each node with correct indentation.
 */
export function flattenTree(nodes: FolderNode[]): FolderNode[] {
  const result: FolderNode[] = [];

  function walk(nodes: FolderNode[]) {
    for (const node of nodes) {
      result.push(node);
      walk(node.children);
    }
  }

  walk(nodes);
  return result;
}


// ─────────────────────────────────────────────────────────────────────────────
// getDescendantIds
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the IDs of all descendant folders of a given folder (children,
 * grandchildren, etc.) using BFS over the flat folders array.
 *
 * The source folder's own ID is NOT included in the result.
 *
 * Used for:
 *   - script filter  — when selecting a folder, include scripts from descendants
 *   - circular-ref guard — a folder cannot be moved under its own descendant
 */
export function getDescendantIds(folderId: string, folders: Folder[]): string[] {
  const result: string[] = [];
  const queue = [folderId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = folders.filter((f) => f.parent_id === current);
    for (const child of children) {
      result.push(child.id);
      queue.push(child.id);
    }
  }

  return result;
}


// ─────────────────────────────────────────────────────────────────────────────
// buildScriptCountByFolder
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Counts how many scripts belong to each folder, including scripts in
 * descendant folders (so parent folder badges show the full subtree count).
 *
 * Pass in a pre-filtered scripts array (e.g. filtered by active Script Type tab)
 * so the counts reflect the current tab view.
 *
 * Algorithm:
 *   Step 1 — count scripts directly assigned to each folder (direct counts).
 *   Step 2 — for each child folder, add its direct count to the parent's total.
 *
 * This single-pass roll-up is sufficient for the MVP 2-level limit.
 * For deeper nesting, a multi-pass or recursive approach would be needed.
 */
export function buildScriptCountByFolder(
  scripts: Script[],
  folders: Folder[],
): Record<string, number> {
  // Step 1: direct counts
  const direct: Record<string, number> = {};
  for (const s of scripts) {
    if (s.folder_id) {
      direct[s.folder_id] = (direct[s.folder_id] ?? 0) + 1;
    }
  }

  // Step 2: roll child counts up to their parent
  const totals: Record<string, number> = { ...direct };
  for (const folder of folders) {
    if (!folder.parent_id) continue; // root folders have nothing to roll up to
    totals[folder.parent_id] = (totals[folder.parent_id] ?? 0) + (direct[folder.id] ?? 0);
  }

  return totals;
}

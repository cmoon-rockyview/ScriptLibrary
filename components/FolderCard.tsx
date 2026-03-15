/**
 * components/FolderCard.tsx
 *
 * Displays one virtual folder as a clickable card in the right-side content area.
 *
 * Shown when the user has selected a parent folder that has child folders.
 * Each card represents one direct child of the selected folder.
 * Clicking the card navigates into that child folder (via onClick → handleSelectFolder).
 *
 * Visually mirrors ScriptCard (same border, radius, hover effects) so folder rows
 * and script rows feel consistent in the same list.
 */

import type { Folder } from '@/types/script';

interface FolderCardProps {
  /** The child folder to display */
  folder: Folder;

  /**
   * Total script count for this folder, including scripts in descendant folders.
   * Sourced from scriptCountByFolder (the same rolled-up counts shown in the sidebar).
   */
  scriptCount: number;

  /** Called when the card is clicked — parent sets selectedFolderId to this folder */
  onClick: () => void;
}

export default function FolderCard({ folder, scriptCount, onClick }: FolderCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full bg-gradient-to-br from-amber-50 to-amber-100/50 dark:from-amber-950/40 dark:to-amber-900/20 border border-amber-200/60 dark:border-amber-700/40 rounded-xl px-4 py-2 hover:shadow-md hover:border-amber-400 dark:hover:border-amber-600 hover:-translate-y-0.5 transition-all duration-200 text-left flex items-center gap-3 relative overflow-hidden"
    >
      {/* Subtle gradient background on hover */}
      <div className="absolute inset-0 bg-gradient-to-r from-amber-400/0 to-amber-400/0 group-hover:from-amber-400/10 group-hover:to-amber-400/5 opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none" />

      {/* Folder icon */}
      <div className="relative flex-shrink-0 z-10">
        <div className="w-7 h-7 bg-gradient-to-br from-amber-400/20 to-amber-500/20 rounded-lg flex items-center justify-center transition-colors duration-200">
          <svg className="w-4 h-4 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
          </svg>
        </div>
      </div>

      {/* Folder name */}
      <span className="relative flex-1 font-semibold text-sm text-slate-900 dark:text-slate-200 truncate z-10 transition-colors duration-200 group-hover:text-amber-700 dark:group-hover:text-amber-400">
        {folder.name}
      </span>

      {/* Script count badge */}
      <span className="relative text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-100/80 dark:bg-amber-900/40 px-2.5 py-1 rounded-full transition-all duration-200 group-hover:bg-amber-200 dark:group-hover:bg-amber-800/50 group-hover:text-amber-800 dark:group-hover:text-amber-300 z-10">
        {scriptCount} script{scriptCount !== 1 ? 's' : ''}
      </span>

      {/* Right chevron — indicates this card is navigable */}
      <svg
        className="relative w-5 h-5 text-amber-300 dark:text-amber-700 z-10 transition-colors duration-200 group-hover:text-amber-500 dark:group-hover:text-amber-400"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}

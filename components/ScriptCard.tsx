/**
 * components/ScriptCard.tsx
 *
 * Displays one script as a compact single-row item on the Script List page.
 * Shows a left color stripe (per script type), type badge, title, purpose, tags and copy.
 * Clicking the title navigates to the script detail page.
 */

'use client';

import { useRef } from 'react';
import TagBadge from '@/components/TagBadge';
import CopyButton from '@/components/CopyButton';
// Note: no Link import — title click now opens the preview modal
import { SCRIPT_TYPE_COLORS } from '@/lib/constants';
import type { Script } from '@/types/script';

interface ScriptCardProps {
  script: Script;
  /** Called when the card is clicked (not dragged) — opens the preview modal */
  onPreview: (script: Script) => void;
}

export default function ScriptCard({ script, onPreview }: ScriptCardProps) {
  // Distinguish a drag gesture from a regular click so dragging to a folder
  // does not accidentally open the preview modal.
  const isDragging = useRef(false);
  const purposePreview = script.purpose
    ? script.purpose.length > 80
      ? script.purpose.slice(0, 80) + '...'
      : script.purpose
    : null;

  const colors = SCRIPT_TYPE_COLORS[script.script_type];

  return (
    <div
      draggable
      onDragStart={(e) => {
        isDragging.current = true;
        e.dataTransfer.setData('text/plain', script.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={() => { isDragging.current = false; }}
      onClick={() => { if (!isDragging.current) onPreview(script); }}
      className="group relative bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm border border-slate-200/60 dark:border-slate-700/60 rounded-2xl overflow-hidden hover:shadow-xl hover:shadow-accent-500/10 dark:hover:shadow-accent-500/5 hover:border-accent-300 dark:hover:border-accent-700 hover:-translate-y-0.5 transition-all duration-300 cursor-pointer active:opacity-70 flex"
    >
      {/* Left color stripe — per script type */}
      <div className={`w-1.5 flex-shrink-0 ${colors.stripe}`} />

      {/* Card content */}
      <div className="flex-1 px-4 py-3.5 relative">
        {/* Subtle hover glow */}
        <div className="absolute inset-0 bg-gradient-to-r from-accent-500/0 to-accent-500/0 group-hover:from-accent-500/5 group-hover:to-accent-500/5 dark:group-hover:from-accent-500/10 dark:group-hover:to-accent-500/10 transition-all duration-500 pointer-events-none" />

        <div className="relative flex items-center gap-3">

          {/* Script type badge */}
          <span className={`hidden sm:inline-flex text-xs font-bold px-2.5 py-1 rounded-lg flex-shrink-0 ${colors.badge}`}>
            {script.script_type}
          </span>

          {/* Title + purpose */}
          <div className="flex-1 min-w-0 flex items-baseline gap-2">
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 group-hover:text-accent-600 dark:group-hover:text-accent-400 transition-colors whitespace-nowrap">
              {script.title}
            </span>
            {purposePreview && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                — {purposePreview}
              </span>
            )}
          </div>

          {/* Tags */}
          {script.tags && script.tags.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 flex-shrink-0">
              {script.tags.slice(0, 3).map((tag) => (
                <TagBadge key={tag} tag={tag} />
              ))}
              {script.tags.length > 3 && (
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-full">
                  +{script.tags.length - 3}
                </span>
              )}
            </div>
          )}

          {/* Version + date + copy */}
          <div className="flex items-center gap-3 flex-shrink-0 text-xs text-slate-400 dark:text-slate-500">
            <span className="hidden sm:inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-medium">
              v{script.version_no}
            </span>
            <span className="hidden sm:block">{new Date(script.updated_at).toLocaleDateString()}</span>
            {/* Stop propagation so copying doesn't also open the preview modal */}
            <div onClick={(e) => e.stopPropagation()}>
              <CopyButton text={script.full_script} />
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

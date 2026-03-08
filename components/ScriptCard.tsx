/**
 * components/ScriptCard.tsx
 *
 * Displays one script as a compact single-row item on the Script List page.
 * Shows title, purpose (inline), tags, and a quick Copy button.
 * Clicking the title navigates to the script detail page.
 */

'use client';

import Link from 'next/link';
import TagBadge from '@/components/TagBadge';
import CopyButton from '@/components/CopyButton';
import type { Script } from '@/types/script';

interface ScriptCardProps {
  script: Script;
}

export default function ScriptCard({ script }: ScriptCardProps) {
  // Truncate purpose to keep cards compact
  const purposePreview = script.purpose
    ? script.purpose.length > 80
      ? script.purpose.slice(0, 80) + '...'
      : script.purpose
    : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 hover:shadow-md hover:border-indigo-200 hover:-translate-y-0.5 transition-all duration-200">

      {/* Single row: title + purpose + tags + copy */}
      <div className="flex items-center gap-3">

        {/* Left: title and inline purpose */}
        <div className="flex-1 min-w-0 flex items-baseline gap-2">
          <Link
            href={`/scripts/${script.id}`}
            className="font-semibold text-sm text-slate-900 hover:text-indigo-600 transition-colors whitespace-nowrap"
          >
            {script.title}
          </Link>

          {purposePreview && (
            <span className="text-xs text-slate-500 truncate hidden sm:block">
              — {purposePreview}
            </span>
          )}
        </div>

        {/* Middle: tags (hidden on very small screens) */}
        {script.tags && script.tags.length > 0 && (
          <div className="hidden md:flex items-center gap-1 flex-shrink-0">
            {script.tags.slice(0, 3).map((tag) => (
              <TagBadge key={tag} tag={tag} />
            ))}
            {script.tags.length > 3 && (
              <span className="text-xs text-slate-400">+{script.tags.length - 3}</span>
            )}
          </div>
        )}

        {/* Right: version, date, copy */}
        <div className="flex items-center gap-2 flex-shrink-0 text-xs text-slate-400">
          <span className="hidden sm:block">v{script.version_no}</span>
          <span className="hidden sm:block">{new Date(script.created_at).toLocaleDateString()}</span>
          <CopyButton text={script.full_script} />
        </div>

      </div>
    </div>
  );
}

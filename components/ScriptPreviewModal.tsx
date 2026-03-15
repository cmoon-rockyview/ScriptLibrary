/**
 * components/ScriptPreviewModal.tsx
 *
 * Modal popup that shows a full preview of a script when the user clicks a
 * ScriptCard on the list page. Displays metadata, the full script code, and
 * quick-action buttons (copy, edit).
 *
 * Closes via: X button, Escape key, backdrop click.
 */

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vs2015 } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import sql from 'react-syntax-highlighter/dist/esm/languages/hljs/sql';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import powershell from 'react-syntax-highlighter/dist/esm/languages/hljs/powershell';
import bash from 'react-syntax-highlighter/dist/esm/languages/hljs/bash';
import plaintext from 'react-syntax-highlighter/dist/esm/languages/hljs/plaintext';
import TagBadge from '@/components/TagBadge';
import CopyButton from '@/components/CopyButton';
import { SCRIPT_TYPE_COLORS } from '@/lib/constants';
import type { Script, ScriptType } from '@/types/script';

// Register only the languages we need (keeps bundle small)
SyntaxHighlighter.registerLanguage('sql', sql);
SyntaxHighlighter.registerLanguage('python', python);
SyntaxHighlighter.registerLanguage('powershell', powershell);
SyntaxHighlighter.registerLanguage('bash', bash);
SyntaxHighlighter.registerLanguage('plaintext', plaintext);

/** Map our ScriptType values to highlight.js language names */
function getLanguage(scriptType: ScriptType): string {
  switch (scriptType) {
    case 'T-SQL':
    case 'PL/SQL':
    case 'MySQL':
      return 'sql';
    case 'Python':
      return 'python';
    case 'PowerShell':
      return 'powershell';
    case 'Bash':
      return 'bash';
    default:
      return 'plaintext';
  }
}

interface ScriptPreviewModalProps {
  script: Script;
  onClose: () => void;
}

export default function ScriptPreviewModal({ script, onClose }: ScriptPreviewModalProps) {
  const router = useRouter();
  const colors = SCRIPT_TYPE_COLORS[script.script_type];

  // Close on Escape key
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const updatedDate = new Date(script.updated_at).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Panel — stop clicks from closing the modal */}
      <div
        className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-black/30 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header ───────────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">

          {/* Left stripe accent */}
          <div className={`w-1 self-stretch rounded-full flex-shrink-0 ${colors.stripe}`} />

          {/* Type badge + title */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${colors.badge}`}>
                {script.script_type}
              </span>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                v{script.version_no} · Updated {updatedDate}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {script.title}
            </h2>
          </div>

          {/* Close button */}
          <button
            onClick={onClose}
            className="flex-shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close preview"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ── Scrollable body ───────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">

          {/* Purpose + Note — side by side when both present, full-width when only one */}
          {(script.purpose || script.note) && (
            <div className={`grid gap-4 ${script.purpose && script.note ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {script.purpose && (
                <div>
                  <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Purpose</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{script.purpose}</p>
                </div>
              )}
              {script.note && (
                <div>
                  <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Note</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{script.note}</p>
                </div>
              )}
            </div>
          )}

          {/* Tags */}
          {script.tags && script.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {script.tags.map((tag) => (
                <TagBadge key={tag} tag={tag} />
              ))}
            </div>
          )}

          {/* Code block — IDE-style panel */}
          {script.full_script ? (
            <div
              className="rounded-xl overflow-hidden"
              style={{
                background: '#0d0d0d',
                boxShadow: '0 0 0 1px rgb(var(--accent-600) / 0.25), 0 0 32px rgb(var(--accent-600) / 0.08), 0 8px 32px rgba(0,0,0,0.5)',
              }}
            >
              {/* Toolbar */}
              <div
                className="flex items-center justify-between px-4 py-2.5"
                style={{ background: '#181818', borderBottom: '1px solid #252525' }}
              >
                {/* macOS-style traffic lights */}
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full" style={{ background: '#ff5f57' }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: '#febc2e' }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: '#28c840' }} />
                </div>

                {/* Language label */}
                <span
                  className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md"
                  style={{ color: 'rgb(var(--accent-400))', background: 'rgb(var(--accent-600) / 0.12)', border: '1px solid rgb(var(--accent-600) / 0.22)' }}
                >
                  {script.script_type}
                </span>

                {/* Inline copy icon */}
                <button
                  onClick={async () => { if (script.full_script) await navigator.clipboard.writeText(script.full_script); }}
                  className="transition-colors p-1 rounded"
                  style={{ color: '#555' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#ccc')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#555')}
                  title="Copy code"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </button>
              </div>

              {/* Code */}
              <div className="overflow-auto max-h-96">
                <SyntaxHighlighter
                  language={getLanguage(script.script_type)}
                  style={vs2015}
                  customStyle={{
                    margin: 0,
                    padding: '1.25rem 1rem',
                    borderRadius: 0,
                    fontSize: '0.8rem',
                    lineHeight: '1.75',
                    background: '#0d0d0d',
                    minWidth: 'max-content',
                  }}
                  showLineNumbers
                  lineNumberStyle={{
                    color: '#333',
                    fontSize: '0.7rem',
                    minWidth: '2.5em',
                    paddingRight: '1.5em',
                    userSelect: 'none',
                  }}
                  wrapLongLines={false}
                >
                  {script.full_script}
                </SyntaxHighlighter>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-sm text-slate-400 dark:text-slate-500 italic text-center border border-dashed border-slate-200 dark:border-slate-700">
              No script content saved yet.
            </div>
          )}
        </div>

        {/* ── Footer actions ────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700 flex-shrink-0 bg-slate-50/60 dark:bg-slate-800/60">
          <CopyButton text={script.full_script} label="Copy Script" />
          <button
            onClick={() => router.push(`/scripts/${script.id}/edit`)}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl bg-accent-600 hover:bg-accent-700 text-white transition-colors shadow-sm shadow-accent-500/30"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Edit
          </button>
          <span className="ml-auto text-xs text-slate-400 dark:text-slate-500">
            Press Esc to close
          </span>
        </div>
      </div>
    </div>
  );
}

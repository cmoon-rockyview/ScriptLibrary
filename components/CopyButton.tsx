/**
 * components/CopyButton.tsx
 *
 * A button that copies a given text to the clipboard when clicked.
 * After copying, it shows "Copied!" for 2 seconds, then resets to "Copy".
 *
 * Props:
 *   text  — the string to copy to the clipboard
 *   label — (optional) custom button label, defaults to "Copy"
 *   className — (optional) extra Tailwind classes for styling
 *
 * Usage:
 *   <CopyButton text={script.full_script} />
 *   <CopyButton text={script.full_script} label="Copy Script" />
 *
 * How clipboard access works:
 *   The browser provides a built-in API called navigator.clipboard.
 *   We call navigator.clipboard.writeText(text) which copies the text
 *   to the user's system clipboard. No external library needed.
 *
 * Note: This must be a Client Component ('use client') because it uses
 * React state (useState) and browser APIs (navigator.clipboard),
 * which are not available during server-side rendering.
 */

'use client';

import { useState } from 'react';

interface CopyButtonProps {
  text: string | null;
  label?: string;
  className?: string;
}

export default function CopyButton({ text, label = 'Copy', className = '' }: CopyButtonProps) {
  // `copied` tracks whether the copy was just performed.
  // When true, we show "Copied!" instead of the normal label.
  const [copied, setCopied] = useState(false);

  // handleCopy is called when the user clicks the button
  async function handleCopy() {
    // If there is no text to copy, do nothing
    if (!text) return;

    try {
      // Copy the text to the system clipboard
      await navigator.clipboard.writeText(text);

      // Show the "Copied!" feedback
      setCopied(true);

      // Reset the button label back to normal after 2 seconds
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      // If clipboard access fails (e.g. browser permissions), log the error.
      // In production you might show a user-facing error message instead.
      console.error('Failed to copy to clipboard:', error);
    }
  }

  return (
    <button
      onClick={handleCopy}
      disabled={!text}
      className={`
        px-4 py-2 text-sm font-semibold rounded-xl transition-all duration-300 flex items-center gap-1.5 shadow-sm
        ${copied
          ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white cursor-default shadow-emerald-500/30'
          : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-700 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-md hover:shadow-violet-500/10'
        }
        ${className}
      `}
      // Prevent the button from doing anything visual on click if already in "Copied!" state
      aria-label={copied ? 'Script copied to clipboard' : `Copy ${label}`}
    >
      {copied ? (
        <>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
          </svg>
          <span>Copied!</span>
        </>
      ) : (
        <>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

/**
 * components/ScriptPreview.tsx
 *
 * Displays a script with syntax highlighting — colorized code display based
 * on the programming language (SQL, Python, Bash, etc.).
 *
 * Props:
 *   script     — the code text to display
 *   scriptType — used to determine which language grammar to apply for coloring
 *   maxHeight  — (optional) CSS max-height value, e.g. "400px". Defaults to no limit.
 *
 * Usage:
 *   <ScriptPreview script={script.full_script} scriptType={script.script_type} />
 *   <ScriptPreview script={script.full_script} scriptType="Python" maxHeight="300px" />
 *
 * Library used: react-syntax-highlighter
 *   - A React component that wraps the Prism.js syntax highlighter
 *   - Prism knows the grammar rules for dozens of programming languages
 *   - We use the "vscDarkPlus" theme which looks like VS Code's dark theme
 *
 * This must be a Client Component ('use client') because react-syntax-highlighter
 * uses browser APIs that are not available during server-side rendering.
 */

'use client';

import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { SCRIPT_TYPE_TO_LANGUAGE } from '@/lib/constants';
import type { ScriptType } from '@/types/script';

interface ScriptPreviewProps {
  script: string | null;
  scriptType: ScriptType;
  maxHeight?: string;
}

export default function ScriptPreview({ script, scriptType, maxHeight }: ScriptPreviewProps) {
  // Look up the Prism language identifier for this script type.
  // e.g. "T-SQL" → "sql", "Python" → "python"
  const language = SCRIPT_TYPE_TO_LANGUAGE[scriptType] ?? 'text';

  // If no script content, show a placeholder message
  if (!script) {
    return (
      <div className="bg-gray-800 rounded-md p-4 text-gray-500 text-sm italic">
        No script content.
      </div>
    );
  }

  return (
    <div
      className="rounded-md overflow-hidden text-sm"
      style={maxHeight ? { maxHeight, overflow: 'auto' } : undefined}
    >
      {/*
        SyntaxHighlighter renders the code with colorized tokens.
        - language: tells Prism which grammar rules to use
        - style: the color theme (vscDarkPlus = VS Code dark theme)
        - showLineNumbers: displays line numbers on the left side
        - wrapLongLines: wraps long lines instead of scrolling horizontally
      */}
      <SyntaxHighlighter
        language={language}
        style={vscDarkPlus}
        showLineNumbers
        wrapLongLines={false}
        customStyle={{
          margin: 0,
          borderRadius: '0.375rem',
          fontSize: '0.85rem',
        }}
      >
        {script}
      </SyntaxHighlighter>
    </div>
  );
}

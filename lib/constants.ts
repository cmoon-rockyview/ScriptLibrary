/**
 * lib/constants.ts
 *
 * Application-wide constants used across multiple components and pages.
 *
 * Centralizing constants here means:
 * - You only need to update a value in one place
 * - Other files import from here instead of duplicating the same values
 */

import type { ScriptType } from '@/types/script';


/**
 * SCRIPT_TYPES — all allowed script type values.
 *
 * These must exactly match the CHECK constraint in supabase/schema.sql.
 * Used in:
 *   - Dropdown menus (create/edit form, filter dropdown)
 *   - Syntax highlighting language mapping
 *
 * The `as const` suffix makes TypeScript treat this as a readonly tuple
 * of literal string values, which is needed for strict typing.
 */
export const SCRIPT_TYPES: ScriptType[] = [
  'T-SQL',
  'PL/SQL',
  'MySQL',
  'Python',
  'PowerShell',
  'Bash',
  'Other',
];


/**
 * SCRIPT_TYPE_TO_LANGUAGE — maps a ScriptType to the language identifier
 * used by the react-syntax-highlighter (Prism) library.
 *
 * Prism uses specific language names like "sql", "python", "bash", etc.
 * This mapping translates from our app's ScriptType values to Prism's language IDs.
 */
export const SCRIPT_TYPE_TO_LANGUAGE: Record<ScriptType, string> = {
  'T-SQL':      'sql',
  'PL/SQL':     'sql',
  'MySQL':      'sql',
  'Python':     'python',
  'PowerShell': 'powershell',
  'Bash':       'bash',
  'Other':      'text',
};


/**
 * SCRIPT_TYPE_COLORS — per-type color tokens for visual differentiation.
 *
 * Each value holds two complete Tailwind class strings:
 *   stripe — the left accent stripe background color on ScriptCard
 *   badge  — full class string for the type pill (bg + text + border + dark variants)
 *
 * All class strings are literal so Tailwind's content scanner includes them.
 */
export const SCRIPT_TYPE_COLORS: Record<ScriptType, { stripe: string; badge: string }> = {
  'T-SQL':      { stripe: 'bg-blue-500',    badge: 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800' },
  'PL/SQL':     { stripe: 'bg-indigo-500',  badge: 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800' },
  'MySQL':      { stripe: 'bg-orange-500',  badge: 'bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800' },
  'Python':     { stripe: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' },
  'PowerShell': { stripe: 'bg-sky-500',     badge: 'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' },
  'Bash':       { stripe: 'bg-amber-500',   badge: 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  'Other':      { stripe: 'bg-slate-400',   badge: 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
};

/**
 * TAG_COLORS — 8-color palette for tag badges.
 * Color is picked by: tagString.charCodeAt(0) % TAG_COLORS.length
 * This gives each tag a stable color based on its first character.
 */
export const TAG_COLORS = [
  'bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-900/50 dark:text-violet-300 dark:border-violet-800',
  'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-800',
  'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800',
  'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800',
  'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-900/50 dark:text-rose-300 dark:border-rose-800',
  'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-900/50 dark:text-cyan-300 dark:border-cyan-800',
  'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-800',
  'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-300 dark:border-indigo-800',
];

/**
 * DEFAULT_USER — the placeholder value for created_by / updated_by fields.
 *
 * Used by any legacy code path that has not yet been updated to use real
 * Supabase Auth. With RLS now enforced, new writes should always supply
 * the real user_id and email instead of this constant.
 */
export const DEFAULT_USER = 'local_user';


/**
 * ADMIN_EMAIL — the email address of the sole administrator account.
 *
 * This account has full read/write access to every user's scripts and folders
 * via the is_admin() RLS function in Supabase.
 * Used in the NavBar to conditionally show an "Admin" badge.
 */
export const ADMIN_EMAIL = 'cloudgisdeveloper@gmail.com';


// ─────────────────────────────────────────────────────────────
// Drag-and-Drop Import Helpers
// ─────────────────────────────────────────────────────────────

/**
 * EXTENSION_TO_SCRIPT_TYPE — maps a file extension (with the leading dot)
 * to the corresponding ScriptType value used in the application.
 *
 * Note: .sql files default to 'T-SQL'. The user can change the type in the
 * import form before saving if their file is actually PL/SQL or MySQL.
 */
export const EXTENSION_TO_SCRIPT_TYPE: Record<string, ScriptType> = {
  '.sql':  'T-SQL',
  '.py':   'Python',
  '.ps1':  'PowerShell',
  '.sh':   'Bash',
  '.bash': 'Bash',
};

/**
 * getScriptTypeFromFilename — reads the file extension and returns the matching ScriptType.
 *
 * Falls back to 'Other' if the extension is not recognised.
 *
 * Examples:
 *   "backup.py"    → "Python"
 *   "audit.sql"    → "T-SQL"
 *   "start.sh"     → "Bash"
 *   "report.txt"   → "Other"
 *   "README"       → "Other"
 */
export function getScriptTypeFromFilename(filename: string): ScriptType {
  // Find the position of the last dot in the filename
  const lastDot = filename.lastIndexOf('.');

  // If there is no dot, the file has no extension → default to 'Other'
  if (lastDot === -1) return 'Other';

  // Extract the extension and convert to lowercase for case-insensitive matching
  // e.g. "Backup.PY" → ".py"
  const ext = filename.slice(lastDot).toLowerCase();

  // Look up the extension; if not found, use 'Other'
  return EXTENSION_TO_SCRIPT_TYPE[ext] ?? 'Other';
}

/**
 * getTitleFromFilename — strips the file extension to produce a suggested script title.
 *
 * Examples:
 *   "backup_users.py"   → "backup_users"
 *   "audit_logins.sql"  → "audit_logins"
 *   "README"            → "README"   (no extension → return as-is)
 */
export function getTitleFromFilename(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot === -1 ? filename : filename.slice(0, lastDot);
}

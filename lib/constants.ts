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
 * DEFAULT_USER — the placeholder value for created_by / updated_by fields.
 *
 * Since there is no authentication in the MVP, all scripts are attributed
 * to this fixed string. When Supabase Auth is added later, replace usages
 * of this constant with the real authenticated user ID.
 */
export const DEFAULT_USER = 'local_user';

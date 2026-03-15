/**
 * types/script.ts
 *
 * TypeScript type definitions for the Script Library application.
 *
 * TypeScript is like a stricter version of JavaScript — it lets you define
 * what shape your data should have, and then it catches errors at compile time
 * if you try to use data in the wrong way.
 *
 * These types mirror the column names in the Supabase `scripts` table.
 */


/**
 * ScriptType — the allowed values for the script_type field.
 *
 * This is a "union type" — it means the value can only be one of these strings.
 * TypeScript will show an error if you try to assign any other value.
 */
export type ScriptType = 'T-SQL' | 'PL/SQL' | 'MySQL' | 'Python' | 'PowerShell' | 'Bash' | 'Other';


/**
 * Script — represents one complete script record as returned from Supabase.
 *
 * Every property here matches a column in the `scripts` database table.
 * The `?` after some property names means the field can be null (optional).
 */
export interface Script {
  id: string;               // UUID — unique identifier for this script
  user_id: string | null;   // UUID of the Supabase Auth user who owns this script; null = pre-auth legacy row
  title: string;            // Display name — required
  script_type: ScriptType;  // One of the allowed script types
  full_script: string | null;  // The actual code — can be null if not entered yet
  task: string | null;      // The specific task or job this script performs
  purpose: string | null;   // What the script does (broader description)
  note: string | null;      // Extra notes or instructions
  tags: string[];           // Array of tag strings, e.g. ["auth", "users"]
  folder_id: string | null; // UUID of the virtual folder this script belongs to; null = Unfiled
  created_by: string;       // Who created it — defaults to 'local_user' for MVP
  updated_by: string;       // Who last edited it — defaults to 'local_user' for MVP
  created_at: string;       // ISO 8601 datetime string, e.g. "2026-03-07T10:00:00Z"
  updated_at: string;       // ISO 8601 datetime string — auto-updated by DB trigger
  version_no: number;       // How many times the script has been saved/edited
  is_deleted: boolean;      // Soft delete flag — true means the script is hidden
}


/**
 * CreateScriptInput — the data required when creating a new script.
 *
 * We omit auto-generated fields (id, created_at, updated_at, version_no, is_deleted)
 * because the database handles those automatically.
 */
export type CreateScriptInput = {
  title: string;
  script_type: ScriptType;
  full_script?: string;       // Optional — can be saved later
  task?: string;              // Optional
  purpose?: string;           // Optional
  note?: string;              // Optional
  tags?: string[];            // Optional — defaults to empty array
  folder_id?: string | null;  // Optional — assigns to a folder; null = Unfiled
};


/**
 * UpdateScriptInput — the data that can be changed when editing an existing script.
 *
 * The application reads the current version_no first, then passes it back
 * incremented by 1 when sending the update. updated_at is handled by the DB trigger.
 */
export type UpdateScriptInput = {
  title: string;
  script_type: ScriptType;
  full_script?: string;
  task?: string;
  purpose?: string;
  note?: string;
  tags?: string[];
  folder_id?: string | null;  // Optional — assigns to a folder; null = Unfiled
};


/**
 * DroppedFile — represents a single script file that the user dragged into the app.
 *
 * Created entirely on the client side when the user drops files onto the page.
 * The app reads the file's contents and guesses the script type from the extension,
 * then shows this data pre-filled in the import form before the user saves.
 */
export interface DroppedFile {
  /** The original filename including extension, e.g. "backup_users.py" */
  filename: string;

  /** The filename without its extension — used as a suggested title the user can edit */
  suggestedTitle: string;

  /** The full text content read from the file — maps to the full_script field */
  content: string;

  /** The script type we guessed from the file extension — user can change it in the form */
  detectedType: ScriptType;

  /**
   * UUID of the virtual folder to assign this script to after saving.
   * Set when the file was imported as part of an OS folder drop (feature 7-3).
   * Undefined when the file was dropped individually (feature 7-1).
   */
  preAssignedFolderId?: string;
}


/**
 * Folder — represents one virtual folder record from the `folders` table.
 *
 * Folders are used to organise scripts into named groups.
 * A script belongs to at most one folder (folder_id on the scripts table).
 * Deleting a folder does NOT delete its scripts — they become "Unfiled".
 */
export interface Folder {
  id: string;                 // UUID primary key
  user_id: string | null;     // UUID of the Supabase Auth user who owns this folder; null = pre-auth legacy row
  name: string;               // Display name, e.g. "Database Maintenance"
  parent_id: string | null;   // UUID of parent folder; null = root level
  created_by: string;         // User email; 'local_user' for pre-auth legacy rows
  created_at: string;         // ISO 8601 datetime string
  updated_at: string;         // ISO 8601 datetime string
  is_deleted: boolean;        // Soft delete flag
}

/**
 * FolderNode — a Folder enriched with its children and depth level.
 * Built client-side by buildFolderTree(); never stored in Supabase.
 * depth 0 = root level, depth 1 = one level below root (max in MVP UI).
 */
export interface FolderNode extends Folder {
  children: FolderNode[];
  depth: number;
}

/**
 * CreateFolderInput — the data required when inserting a new folder.
 */
export type CreateFolderInput = {
  name: string;
  parent_id?: string | null;  // Optional; null/undefined = root level
};

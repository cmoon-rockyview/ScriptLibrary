-- =============================================================
-- supabase/schema.sql
-- Script Library MVP - Database Schema
--
-- HOW TO USE:
-- 1. Go to https://supabase.com and open your project dashboard
-- 2. Click "SQL Editor" in the left sidebar
-- 3. Paste this entire file and click "Run"
-- 4. The scripts table and supporting objects will be created
-- =============================================================


-- Ensure the UUID helper function used by gen_random_uuid() is available.
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- =============================================================
-- MAIN TABLE: scripts
-- Stores all script records for the library.
-- =============================================================
CREATE TABLE IF NOT EXISTS scripts (

  -- id: A universally unique identifier generated automatically for each row.
  -- UUID is better than a sequential integer because it avoids exposing record counts.
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- title: The display name for the script. Required.
  -- This is the most visible field and is heavily used in search.
  title         TEXT NOT NULL,

  -- script_type: The programming language or SQL dialect.
  -- The CHECK constraint limits values to the approved list — no free-text allowed.
  script_type   TEXT NOT NULL CHECK (
    script_type IN ('T-SQL', 'PL/SQL', 'MySQL', 'Python', 'PowerShell', 'Bash', 'Other')
  ),

  -- full_script: The actual code content of the script.
  -- TEXT in PostgreSQL can store unlimited length, which is needed for long scripts.
  full_script   TEXT,

  -- purpose: A short description of what this script does.
  purpose       TEXT,

  -- note: Any extra information, caveats, or instructions for the script.
  note          TEXT,

  -- tags: An array of text labels for grouping and filtering.
  -- Example: ARRAY['auth', 'users', 'admin']
  -- PostgreSQL natively supports arrays, making this simple to store and query.
  tags          TEXT[] DEFAULT '{}',

  -- created_by / updated_by: Who created or last edited the script.
  -- For MVP there is no login, so these default to 'local_user'.
  -- When Supabase Auth is added later, replace 'local_user' with auth.uid().
  created_by    TEXT NOT NULL DEFAULT 'local_user',
  updated_by    TEXT NOT NULL DEFAULT 'local_user',

  -- created_at / updated_at: Automatic timestamps.
  -- TIMESTAMPTZ stores the time with timezone, which is the safest choice.
  -- updated_at is automatically refreshed by the trigger defined below.
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- version_no: Tracks how many times a script has been edited.
  -- Starts at 1 when created. The application increments this on every edit.
  version_no    INTEGER NOT NULL DEFAULT 1,

  -- is_deleted: Soft delete flag.
  -- Instead of permanently removing a row, we mark it deleted here.
  -- The application always filters WHERE is_deleted = false when listing scripts.
  is_deleted    BOOLEAN NOT NULL DEFAULT FALSE
);


-- =============================================================
-- INDEXES
-- Indexes speed up queries at the cost of a small amount of storage.
-- Without indexes, PostgreSQL scans every row for each search.
-- =============================================================

-- Index on title for faster title-based searches
CREATE INDEX IF NOT EXISTS idx_scripts_title
  ON scripts (title);

-- Index on script_type for faster type filtering
CREATE INDEX IF NOT EXISTS idx_scripts_script_type
  ON scripts (script_type);

-- GIN index on tags array — GIN (Generalized Inverted Index) is the correct
-- index type for array columns. It allows fast "contains" queries on tags.
CREATE INDEX IF NOT EXISTS idx_scripts_tags
  ON scripts USING GIN (tags);

-- Index on is_deleted to speed up the very common filter WHERE is_deleted = false
CREATE INDEX IF NOT EXISTS idx_scripts_is_deleted
  ON scripts (is_deleted);


-- =============================================================
-- AUTO-UPDATE TRIGGER: keeps updated_at current on every edit
--
-- When a script is updated, PostgreSQL automatically calls this
-- function which sets updated_at to the current time.
-- This means the application never needs to manually set updated_at.
-- =============================================================

-- Step 1: Create the function that sets updated_at = NOW()
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  -- NEW refers to the row being inserted or updated
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 2: Attach the function to the scripts table as a trigger
-- The trigger fires BEFORE every UPDATE so updated_at is set correctly
DROP TRIGGER IF EXISTS trg_scripts_updated_at ON scripts;

CREATE TRIGGER trg_scripts_updated_at
  BEFORE UPDATE ON scripts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();


-- =============================================================
-- OPTIONAL: Insert sample data for testing
-- Uncomment the block below if you want to start with some example scripts
-- =============================================================

-- =============================================================
-- MIGRATION: create-folders (run AFTER the initial schema above)
-- Add virtual folder support to the Script Library.
-- Run this block in the Supabase SQL Editor.
-- =============================================================

-- Step 1: Create the folders table
CREATE TABLE IF NOT EXISTS folders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  created_by  TEXT NOT NULL DEFAULT 'local_user',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted  BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_folders_is_deleted ON folders (is_deleted);

-- Reuses the update_updated_at_column() function already created above
DROP TRIGGER IF EXISTS trg_folders_updated_at ON folders;
CREATE TRIGGER trg_folders_updated_at
  BEFORE UPDATE ON folders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Step 2: Add folder_id column to scripts table
-- ON DELETE SET NULL: deleting a folder makes its scripts "Unfiled", not deleted
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS folder_id UUID REFERENCES folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_scripts_folder_id ON scripts (folder_id);

-- =============================================================


-- =============================================================
-- OPTIONAL: Insert sample data for testing
-- Uncomment the block below if you want to start with some example scripts
-- =============================================================

/*
INSERT INTO scripts (title, script_type, full_script, purpose, note, tags) VALUES
(
  'Get all active users',
  'T-SQL',
  'SELECT sp.name, sp.type_desc, sp.is_disabled
FROM   sys.server_principals sp
WHERE  sp.is_disabled = 0
  AND  sp.type IN (''S'', ''U'', ''G'')
ORDER  BY sp.name;',
  'Returns all enabled SQL Server logins and Windows principals',
  'Run on the master database. Requires VIEW SERVER STATE permission.',
  ARRAY['users', 'security', 'admin']
),
(
  'List all databases',
  'T-SQL',
  'SELECT name, state_desc, recovery_model_desc, create_date
FROM   sys.databases
ORDER  BY name;',
  'Shows all databases on the SQL Server instance with their state and recovery model',
  NULL,
  ARRAY['dba', 'databases']
),
(
  'Hello World',
  'Python',
  'print("Hello, World!")',
  'Basic Python script to test the environment',
  NULL,
  ARRAY['test', 'beginner']
);
*/


-- =============================================================
-- MIGRATION: nested-folders (run AFTER the create-folders migration)
-- Adds parent_id self-reference to support sub-folder hierarchy.
-- Run this block in the Supabase SQL Editor.
-- =============================================================

-- Add the parent_id column.
-- NULL means the folder sits at the root level.
-- ON DELETE SET NULL: if a parent is ever hard-deleted, its children
-- fall back to root level rather than being cascade-deleted.
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS parent_id UUID
  REFERENCES folders(id)
  ON DELETE SET NULL;

-- Index for fast "give me all children of folder X" queries
CREATE INDEX IF NOT EXISTS idx_folders_parent_id ON folders (parent_id);


-- =============================================================
-- MIGRATION: user-script-isolation (run AFTER the nested-folders migration)
-- Enforces per-user script/folder visibility via Supabase RLS.
-- Run this entire block in the Supabase SQL Editor.
--
-- What this does:
--   1. Adds a user_id UUID column to scripts and folders so each row knows
--      which Supabase Auth user owns it.
--   2. Creates an is_admin() helper function that returns TRUE when the
--      currently logged-in user is the designated administrator account.
--   3. Enables Row Level Security (RLS) on both tables so the database
--      enforces access control — the application code cannot bypass it.
--   4. Creates 4 policies per table: SELECT, INSERT, UPDATE, DELETE.
--      Regular users can only touch their own rows; admin can touch all rows.
-- =============================================================


-- -------------------------------------------------------------
-- Step 1a: Add user_id to scripts
--
-- user_id stores the UUID from auth.users — the primary key of
-- the Supabase Auth user who created this script.
-- ON DELETE SET NULL: if a user account is ever deleted, their
-- scripts stay in the database (user_id just becomes NULL).
-- NULL = no owner (pre-auth legacy rows). Regular users cannot
-- see these rows once RLS is enabled; admin can still see them.
-- -------------------------------------------------------------
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS user_id UUID
  REFERENCES auth.users(id)
  ON DELETE SET NULL;

-- Index allows fast "WHERE user_id = ..." RLS lookups
CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts (user_id);


-- -------------------------------------------------------------
-- Step 1b: Add user_id to folders
-- Same rationale as scripts above.
-- -------------------------------------------------------------
ALTER TABLE folders
  ADD COLUMN IF NOT EXISTS user_id UUID
  REFERENCES auth.users(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_folders_user_id ON folders (user_id);


-- -------------------------------------------------------------
-- Step 2: Admin helper function
--
-- is_admin() returns TRUE if the current session's JWT email
-- matches the designated administrator account.
--
-- SECURITY DEFINER means the function executes with its owner's
-- privileges, which is required to safely call auth.jwt().
-- STABLE tells Postgres it is safe to cache the result within a
-- single statement (no side-effects, same input → same output).
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT (auth.jwt() ->> 'email') = 'cloudgisdeveloper@gmail.com';
$$;


-- -------------------------------------------------------------
-- Step 3: Enable RLS and create policies for scripts
--
-- After ALTER TABLE ... ENABLE ROW LEVEL SECURITY, Postgres
-- denies ALL access unless a policy explicitly allows it.
-- We create one policy per SQL operation (SELECT/INSERT/UPDATE/
-- DELETE) so the intent of each rule is clear and auditable.
-- -------------------------------------------------------------
ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

-- SELECT: a user may read a script if they own it OR if they are admin.
-- USING runs the check against existing rows when reading.
CREATE POLICY "scripts_select_policy"
  ON scripts FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

-- INSERT: a user may only create scripts they own.
-- WITH CHECK runs the check against the NEW row being inserted.
CREATE POLICY "scripts_insert_policy"
  ON scripts FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

-- UPDATE: a user may update their own scripts; admin may update any.
CREATE POLICY "scripts_update_policy"
  ON scripts FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

-- DELETE: a user may delete their own scripts; admin may delete any.
-- Note: the app uses soft-delete (is_deleted = true), so a hard DELETE
-- is unlikely, but the policy is still required for correctness.
CREATE POLICY "scripts_delete_policy"
  ON scripts FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );


-- -------------------------------------------------------------
-- Step 4: Enable RLS and create policies for folders
-- Same pattern as scripts above.
-- -------------------------------------------------------------
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "folders_select_policy"
  ON folders FOR SELECT
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "folders_insert_policy"
  ON folders FOR INSERT
  WITH CHECK ( user_id = auth.uid() );

CREATE POLICY "folders_update_policy"
  ON folders FOR UPDATE
  USING ( user_id = auth.uid() OR is_admin() );

CREATE POLICY "folders_delete_policy"
  ON folders FOR DELETE
  USING ( user_id = auth.uid() OR is_admin() );

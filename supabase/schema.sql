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

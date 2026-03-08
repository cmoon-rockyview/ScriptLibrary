-- =============================================================
-- supabase/migration_add_mysql_type.sql
-- Adds 'MySQL' as an allowed value for the script_type column.
--
-- HOW TO USE:
-- 1. Go to Supabase dashboard → SQL Editor
-- 2. Paste and run this file
-- =============================================================

-- PostgreSQL does not support ALTER CHECK directly.
-- We must drop the old constraint and add a new one with MySQL included.

-- Step 1: Drop the existing CHECK constraint
ALTER TABLE scripts
  DROP CONSTRAINT IF EXISTS scripts_script_type_check;

-- Step 2: Add the updated CHECK constraint with MySQL included
ALTER TABLE scripts
  ADD CONSTRAINT scripts_script_type_check
  CHECK (script_type IN ('T-SQL', 'PL/SQL', 'MySQL', 'Python', 'PowerShell', 'Bash', 'Other'));

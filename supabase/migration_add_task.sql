-- =============================================================
-- supabase/migration_add_task.sql
-- Adds the `task` column to the existing scripts table.
--
-- HOW TO USE:
-- 1. Go to Supabase dashboard → SQL Editor
-- 2. Paste and run this file
-- =============================================================

-- Add the task column.
-- IF NOT EXISTS prevents an error if you accidentally run this twice.
ALTER TABLE scripts
  ADD COLUMN IF NOT EXISTS task TEXT;

-- Optional: add a comment describing the column's purpose
COMMENT ON COLUMN scripts.task IS 'The specific task or job this script performs (e.g. Audit logins, Generate report)';

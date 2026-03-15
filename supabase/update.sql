 -- Add user_id to folders table
  ALTER TABLE folders
    ADD COLUMN IF NOT EXISTS user_id UUID
    REFERENCES auth.users(id)
    ON DELETE SET NULL;

  CREATE INDEX IF NOT EXISTS idx_folders_user_id ON folders (user_id);

  -- Add user_id to scripts table (if not already done)
  ALTER TABLE scripts
    ADD COLUMN IF NOT EXISTS user_id UUID
    REFERENCES auth.users(id)
    ON DELETE SET NULL;

  CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts (user_id);

  -- Admin helper function
  CREATE OR REPLACE FUNCTION is_admin()
  RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT (auth.jwt() ->> 'email') = 'cloudgisdeveloper@gmail.com';
  $$;

  -- Enable RLS + policies for folders
  ALTER TABLE folders ENABLE ROW LEVEL SECURITY;

  CREATE POLICY "folders_select_policy" ON folders FOR SELECT
    USING ( user_id = auth.uid() OR is_admin() );

  CREATE POLICY "folders_insert_policy" ON folders FOR INSERT
    WITH CHECK ( user_id = auth.uid() );

  CREATE POLICY "folders_update_policy" ON folders FOR UPDATE
    USING ( user_id = auth.uid() OR is_admin() );

  CREATE POLICY "folders_delete_policy" ON folders FOR DELETE
    USING ( user_id = auth.uid() OR is_admin() );

  -- Enable RLS + policies for scripts
  ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

  CREATE POLICY "scripts_select_policy" ON scripts FOR SELECT
    USING ( user_id = auth.uid() OR is_admin() );

  CREATE POLICY "scripts_insert_policy" ON scripts FOR INSERT
    WITH CHECK ( user_id = auth.uid() );

  CREATE POLICY "scripts_update_policy" ON scripts FOR UPDATE
    USING ( user_id = auth.uid() OR is_admin() );

  CREATE POLICY "scripts_delete_policy" ON scripts FOR DELETE
    USING ( user_id = auth.uid() OR is_admin() );

--   Important: After running this, you also need to update your existing folders and scripts rows to set their user_id to
--   your user's UUID. Otherwise RLS will hide them all. Run this in the SQL Editor (replace the email with yours):

  -- Backfill user_id on existing rows for your account
  UPDATE folders
  SET user_id = (
    SELECT id FROM auth.users WHERE email = 'cloudgisdeveloper@gmail.com' LIMIT 1
  )
  WHERE user_id IS NULL;

  UPDATE scripts
  SET user_id = (
    SELECT id FROM auth.users WHERE email = 'cloudgisdeveloper@gmail.com' LIMIT 1
  )
  WHERE user_id IS NULL;
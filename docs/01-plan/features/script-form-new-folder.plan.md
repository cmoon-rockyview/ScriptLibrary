# Plan: Create New Folder from Script Form

**Feature Name**: script-form-new-folder
**Project**: ScriptLibrary
**Author**: Claude
**Date**: 2026-03-14
**Status**: Draft

---

## 1. Background / Problem

When a user adds or edits a script and wants to assign it to a folder, they currently must:
1. Close the script form
2. Navigate to the main page
3. Create the folder via the sidebar
4. Re-open the script form
5. Select the newly created folder

This is a friction-heavy workflow. Users frequently discover they need a new folder only after they have started filling in the script form. There is no way to create a folder without abandoning the script they are writing.

Additionally, the folder assignment field in `ScriptForm` is conditionally hidden when no folders exist or when `availableFolders` is not passed (the `/scripts/new` page passes nothing), making the feature invisible to new users.

---

## 2. Goals

- Allow users to create a new folder directly from within the ScriptForm (both the full-page `/scripts/new` route and the inline modal on the home page)
- Remove the friction of leaving the script form to set up a folder
- Show the folder field consistently — even when no folders exist yet

---

## 3. Non-Goals

- Creating nested (child) folders from within the script form — only root-level folders for now
- Renaming or deleting folders from the script form
- Showing the full folder tree with indentation inside the dropdown

---

## 4. Proposed Solution

### 4.1 UX Description

In the ScriptForm `Folder` section, replace the plain `<select>` with a compound control:

```
Folder
[ Select or create a folder...  ▼ ]

Dropdown options:
  — None (Unfiled) —
  Database Maintenance
  Reporting
  ─────────────────
  + Create new folder…
```

When the user selects **"+ Create new folder…"**:
- An inline text input appears below the dropdown
- User types a folder name and presses Enter or clicks a checkmark
- The folder is created in Supabase immediately
- The new folder is auto-selected in the dropdown
- The text input disappears

### 4.2 Folder field visibility

The folder field must **always** be visible in ScriptForm when `availableFolders` is provided (remove the `length > 0` guard). The `/scripts/new` page must also be updated to fetch and pass `availableFolders`.

---

## 5. Affected Files

| File | Change Type | Description |
|------|-------------|-------------|
| `components/ScriptForm.tsx` | Modified | Add "+ Create new folder" option with inline input; always show folder section when `availableFolders` is provided; add `onFolderCreated` callback prop |
| `app/(app)/scripts/new/page.tsx` | Modified | Fetch folders from Supabase and pass them to ScriptForm; handle new folder callback |
| `components/ScriptList.tsx` | Modified | Update inline modal's `onFolderCreated` handler to add new folder to `folders` state |

---

## 6. Data Model

No schema changes. Uses existing `folders` table and `scripts.folder_id` FK.

New prop added to `ScriptFormProps`:
```typescript
onFolderCreated?: (folder: Folder) => void;
```
This lets parent components (ScriptList modal, scripts/new page) add the newly created folder to their local state without a full page refresh.

---

## 7. User Stories

| # | Story | Acceptance Criteria |
|---|-------|---------------------|
| 1 | As a user adding a script, I want to create a new folder on the fly | "+ Create new folder" option exists in the dropdown; input appears; folder is created and auto-selected |
| 2 | As a user with no folders yet, I want to assign a folder when creating my first script | Folder section is visible even when the folder list is empty; I can type a new folder name |
| 3 | As a user on the `/scripts/new` page, I want to see the folder field | Page fetches folders and passes them to ScriptForm |
| 4 | As a user in the inline modal (home page), I want the new folder to appear in the sidebar immediately | `onFolderCreated` updates `ScriptList.folders` state so sidebar reflects the new folder without a full reload |

---

## 8. Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Folder name already exists | Show inline error; do not create duplicate |
| Empty folder name | Disable confirm button; show placeholder hint |
| Supabase error during folder creation | Show inline error message; keep input open for retry |
| `/scripts/new` requires server-side folder fetch (page is a client component) | Fetch folders client-side on mount using `useEffect` + Supabase client |

---

## 9. Success Criteria

- [ ] User can type a folder name and create it from within ScriptForm
- [ ] New folder is auto-selected after creation
- [ ] Folder section visible on `/scripts/new` page even with zero existing folders
- [ ] New folder appears in FolderSidebar immediately after script is saved (no full page reload needed)
- [ ] Empty name submission is blocked with feedback
- [ ] Duplicate name shows inline error

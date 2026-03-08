


# Updated MVP Requirements


## 0. Authentification
1. Users can register can authetificate with their email. 


## 1. Technology Stack

1. Build the application using **Next.js** with **TypeScript**.
    
2. Use **Supabase** as the backend.
    
3. Supabase access information currently exists in `.\supabase info.txt`.
    
4. The application must be structured so it can later be deployed to **Vercel**.
    
5. Use environment variables for Supabase credentials during implementation.
    

---

## 2. Application Goal

Create a script library application that lets me quickly:

1. store scripts,
    
2. search scripts,
    
3. preview scripts with syntax highlighting,
    
4. copy scripts quickly,
    
5. manage scripts with create, edit, and delete functions.
    

This is currently for **personal use**, but the design should allow **multi-user support later**.

---

## 3. MVP Scope

The MVP must support:

1. Add a new script
    
2. Edit an existing script
    
3. Delete a script
    
4. Search scripts
    
5. View script details
    
6. Copy a script with one click
    
7. Preview scripts with colorful syntax highlighting
    
8. Store script metadata in Supabase
    
9. Track create/update timestamps and user-related fields
    

Authentication is **not required for MVP**, but the database design should allow it later.

---

## 4. Script Types

The application must support storing scripts such as:

- T-SQL
    
- PL/SQL
    
- Python
    
- PowerShell
    
- Bash
    
- Other
    

`ScriptType` should be controlled by predefined values rather than free text.

---

## 5. Data Model

Each script record must contain:

- `Id`
    
- `Title`
    
- `ScriptType`
    
- `FullScript`
    
- `Purpose`
    
- `Note`
    
- `Tags`
    
- `CreatedBy`
    
- `CreatedAt`
    
- `UpdatedBy`
    
- `UpdatedAt`
    
- `IsDeleted` or hard delete strategy
    
- `VersionNo`
    

### Notes

1. `Title` is required so search results are easy to scan.
    
2. `Tags` should support quick grouping and search.
    
3. `VersionNo` is required because you want version support.
    
4. Since there is no authentication yet, `CreatedBy` and `UpdatedBy` can initially use a simple placeholder value such as your name or a fixed string like `local_user`.
    
5. For MVP, version history can be simple:
    
    - when a script is edited, increment `VersionNo`
        
    - optionally store older versions in a separate history table later
        

---

## 6. Search Requirements

The application must provide a search box.

### MVP search behavior

Search should support:

- Title
    
- ScriptType
    
- Purpose
    
- Note
    
- Tags
    

`FullScript` search is optional for MVP and can be included if easy to implement.

### Search behavior details

1. Partial match search
    
2. Case-insensitive search
    
3. Fast filtering of results
    
4. Optional filter by `ScriptType`
    
5. Optional filter by `Tags`
    

---

## 7. Copy and Preview Requirements

1. Each script must have a **Copy** button.
    
2. Clicking copy should copy the **entire script** to clipboard.
    
3. After copy, show a simple success message such as `Copied`.
    
4. Script detail view must show syntax-highlighted preview.
    
5. The preview must use language-aware coloring based on `ScriptType`.
    
6. The script preview should be read-only.
    

---

## 8. Delete Behavior

Since you want delete support, decide MVP behavior as follows:

### Recommended MVP approach

Use **soft delete**:

- mark record as deleted instead of removing it immediately
    

This is safer and works better with versioning.

Possible field:

- `IsDeleted`
    

Default script list should only show non-deleted records.

---

## 9. Versioning Requirements

You said versioning is needed.

### Recommended MVP versioning

Keep versioning simple:

1. Each script has a `VersionNo`
    
2. When the script is edited, version number increases
    
3. For MVP, only keep the latest active record unless history tracking is easy to add
    
4. If version history is added in MVP, store previous versions in a separate table such as `script_versions`
    

### Better practical choice

For MVP:

- store current version in main table
    
- postpone full version-history browsing UI until later
    

---

## 10. User Model

For now:

1. No login is required
    
2. All scripts are visible
    
3. All scripts are manageable within the app
    

For future expansion:

1. Add Supabase Auth
    
2. Support multiple users
    
3. Track true `CreatedBy` / `UpdatedBy`
    
4. Add access control if needed
    

---

## 11. UI Pages for MVP

The MVP should include these pages:

### A. Script List Page

- search box
    
- filter by script type
    
- filter by tags if easy
    
- list of scripts
    
- quick copy button
    
- button to add new script
    

### B. Script Detail Page

- title
    
- script metadata
    
- syntax-highlighted script preview
    
- copy button
    
- edit button
    
- delete button
    

### C. Create Script Page

- form to add new script
    

### D. Edit Script Page

- form to update script
    
- increment version number on save
    

---

## 12. Developer Requirements

1. Every code file must include detailed comments.
    
2. Comments must be easy for a junior developer with no Next.js or Supabase knowledge to follow.
    
3. Code should be clean, beginner-friendly, and easy to maintain.
    
4. Use clear folder structure and naming.
    
5. Avoid overly advanced patterns in MVP unless necessary.
    

---

## 13. Deployment Requirements

1. The application should run locally first.
    
2. The project should be prepared for later deployment to **Vercel**.
    
3. Secrets must not be hardcoded.
    
4. Supabase connection details must come from environment variables.
    

---

# Recommended Final MVP Requirement Statement

You can paste this directly into a vibe-coding prompt:

Build a Next.js application using TypeScript with Supabase as the backend. The application is an MVP script library for personal use now, but it should be structured so it can support multiple users later. The main purpose is to store, search, preview, copy, edit, and delete scripts quickly at work.

The app must support script types such as T-SQL, PL/SQL, Python, PowerShell, Bash, and Other. Each script must contain Id, Title, ScriptType, FullScript, Purpose, Note, Tags, CreatedBy, CreatedAt, UpdatedBy, UpdatedAt, VersionNo, and a soft-delete field if soft delete is used.

The MVP must include a script list page, script detail page, create page, and edit page. Users must be able to search scripts by Title, ScriptType, Purpose, Note, and Tags. Full script search is optional if simple to implement. Search should be case-insensitive and support partial matches.

Each script must have one-click copy functionality and a syntax-highlighted read-only preview based on script type. The app does not need authentication yet, and all scripts are visible. However, the design should allow Supabase Auth and multi-user support later.

All code must include very detailed comments so a junior developer with no knowledge of Next.js or Supabase can understand it easily. The project must be structured for future deployment to Vercel, and all Supabase credentials must be stored in environment variables rather than hardcoded.

---


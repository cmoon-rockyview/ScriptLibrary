# Plan: folder-zip-download

## Feature Summary
Add a "Download ZIP" button to the right panel when a folder is selected. Clicking it packages all scripts in the selected folder (and its descendant sub-folders) into a .zip file that the browser downloads automatically.

## User Story
As a user, when I have a folder selected, I want to download all its scripts as a single ZIP file so I can back them up or share them easily.

## Requirements
- Button appears only when a specific folder is selected (not "All Scripts")
- Includes scripts directly in the selected folder AND in all descendant sub-folders
- Each script is saved as a file: `{title}.{ext}` (extension based on script_type)
- Sub-folder scripts are placed in sub-directories matching the folder name
- ZIP filename: `{folder-name}.zip`
- Uses `jszip` (client-side, no server required)
- Button shows a loading state while zipping
- If no scripts exist, show a toast/alert instead of generating an empty zip

## File Extension Mapping
| Script Type  | Extension |
|-------------|-----------|
| T-SQL       | .sql      |
| PL/SQL      | .sql      |
| MySQL       | .sql      |
| Python      | .py       |
| PowerShell  | .ps1      |
| Bash        | .sh       |
| Other       | .txt      |

## Scope
- **In scope**: Client-side ZIP generation, download button in toolbar, sub-folder structure in zip
- **Out of scope**: Server-side zip endpoint, downloading "All Scripts" view

## Affected Files
- `lib/zipDownload.ts` — new utility: build and trigger zip download
- `components/ScriptList.tsx` — add download button + wiring
- `package.json` — add `jszip` dependency

## Acceptance Criteria
- [ ] "Download ZIP" button visible when folder is selected
- [ ] All scripts (including descendants) included
- [ ] Sub-folder structure preserved in zip
- [ ] Correct file extensions used
- [ ] Button shows loading state during generation
- [ ] Empty folder shows alert instead of empty zip

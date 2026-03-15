# Plan: Folder Name as Tag on Import

**Feature**: folder-import-tag
**Phase**: Plan
**Date**: 2026-03-14
**Status**: Draft
**Source**: RoughIdeas.md § 7-7

---

## 1. Overview

When a user drags and drops an OS folder to import scripts (feature 7-3), the folder name should be **automatically added as a tag** to every script in that import batch. The tag appears pre-filled in the `ScriptForm` inside `FileImportQueue`, so the user can see it, edit it, or remove it before saving each script.

---

## 2. Problem Statement

Scripts imported via folder drop are automatically assigned to a virtual folder (by `folder_id`), but they carry no other marker identifying their origin. When a user later searches or filters by tag, they have no way to find "everything from the Finance folder" without clicking through every folder manually. Auto-tagging with the folder name gives them a fast text-based path to the same set of scripts.

---

## 3. Goals

| Priority | Goal |
|----------|------|
| P0 | Folder name is pre-filled as a tag in every `ScriptForm` shown during a folder-drop import |
| P0 | User can remove the pre-filled tag before saving (it is editable, not locked) |
| P1 | Tag is normalised to lowercase to match existing tag conventions |
| P1 | Duplicate tag is not added if the folder name already exists in the script's tag list |
| P2 | Individual file drops (7-1, no folder context) are unaffected |

---

## 4. Non-Goals

- No auto-tagging when a script is manually assigned to a folder via drag-drop in the sidebar
- No retroactive tagging of scripts already in a folder
- No special tag formatting (e.g. slugify, hyphenate spaces) beyond lowercase
- No tag enforcement — user can freely edit or delete the tag

---

## 5. Key Design Decision: Where to Inject the Tag

The tag can be injected at three points in the pipeline:

| Option | Location | Pros | Cons |
|--------|----------|------|------|
| A | `processFolderDrop` in `lib/folderImport.ts` — add to `DroppedFile.tags` | Tag travels with the file data | Requires new field on `DroppedFile` |
| B | `FileImportQueue` — merge folder name into `initialValues.tags` at render time | No type changes; folder name already available as `preAssignedFolderName` prop | Logic lives in the UI component (slightly less clean) |
| C | `FileImportQueue.handleSave` — inject before the Supabase insert | Invisible to the user (no form preview) | User cannot remove/edit the tag |

**Chosen: Option B** — `FileImportQueue` merges the folder name into `initialValues.tags`.

Reasons:
- The folder name is already available as the `preAssignedFolderName` prop — no data plumbing needed
- The tag is visible and editable in the form before save — satisfies P0 + P0
- No changes needed to `DroppedFile`, `lib/folderImport.ts`, or `lib/folderReader.ts`
- Smallest blast radius: one targeted change in `FileImportQueue`

---

## 6. Tag Normalisation

```
tag = preAssignedFolderName.trim().toLowerCase()
```

Examples:
| Folder name | Tag added |
|-------------|-----------|
| `Finance`   | `finance` |
| `HR Reports` | `hr reports` |
| `ETL_Jobs`  | `etl_jobs` |

Spaces are kept (not hyphenated) because other tags in the app already allow spaces. Lowercasing ensures the tag merges correctly with any hand-typed duplicate check.

---

## 7. Duplicate Prevention

Before adding the tag, check whether it already exists in `initialValues.tags` (case-insensitive):

```typescript
const folderTag = preAssignedFolderName.trim().toLowerCase();
const existingTags = currentFile.preAssignedTags ?? [];  // currently always []
const tags = existingTags.map(t => t.toLowerCase()).includes(folderTag)
  ? existingTags
  : [...existingTags, folderTag];
```

In practice the initial tags are always `[]` (hard-coded in `FileImportQueue`), so the duplicate check is future-proofing rather than a current need.

---

## 8. MVP Feature Scope

### 8.1 Behaviour

- Only applies when `preAssignedFolderName` is provided (OS folder drop context)
- Individual file drops (`preAssignedFolderName` is `undefined`) are unchanged
- The tag is pre-populated in the `ScriptForm` tags field — the same editable chip input the user already uses
- The tag is saved to `scripts.tags` as part of the normal form submit flow — no special save path

### 8.2 User Experience

```
[FileImportQueue modal — folder import]
─────────────────────────────────────────
📁 Saving to folder: Finance

File: audit_logins.sql  ·  Detected type: T-SQL

Title:    [ audit_logins              ]
Type:     [ T-SQL ▼                   ]
Tags:     [ finance ×  ]  ← pre-filled, removable
Script:   [ SELECT sp.name ...        ]

                     [ Skip ]  [ Save & Next → ]
```

---

## 9. Affected Files

| File | Change Type | Summary |
|------|-------------|---------|
| `components/FileImportQueue.tsx` | Modify | Merge lowercased `preAssignedFolderName` into `initialValues.tags` before rendering `ScriptForm` |

No other files need to change.

---

## 10. Acceptance Criteria

| # | Criteria | Priority |
|---|----------|----------|
| AC-01 | After an OS folder drop, each script's `ScriptForm` shows the folder name (lowercased) as a pre-filled tag | P0 |
| AC-02 | The pre-filled tag is editable — user can remove it before saving | P0 |
| AC-03 | The tag is saved to `scripts.tags` when the user saves the script | P0 |
| AC-04 | If the user removes the tag from the form, it is NOT saved | P0 |
| AC-05 | Individual file drops (no `preAssignedFolderName`) show no pre-filled folder tag | P1 |
| AC-06 | If a script's tag list already contains the folder name (case-insensitive), it is not duplicated | P1 |

---

## 11. PDCA Phase Plan

| Phase | Task | Output |
|-------|------|--------|
| Plan | Define requirements and implementation approach | This document |
| Design | Exact code change in `FileImportQueue.tsx` | `folder-import-tag.design.md` |
| Do | Implement the one-line change + test | Updated `FileImportQueue.tsx` |
| Check | Gap analysis | `folder-import-tag.analysis.md` |
| Report | Completion report | `folder-import-tag.report.md` |

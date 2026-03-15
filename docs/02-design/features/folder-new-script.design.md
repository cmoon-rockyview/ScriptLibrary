# Design: Add New Script from Folder

**Summary**: Enable users to create a new script directly from a folder view with automatic folder assignment

**Project**: ScriptLibrary
**Version**: N/A
**Author**: Claude
**Date**: 2026-03-14
**Status**: Draft
**Planning Doc**: [folder-new-script.plan.md](../../01-plan/features/folder-new-script.plan.md)

---

## 1. Overview

### 1.1 Design Goals

- Enable users to create scripts within the context of a specific folder
- Eliminate the need to navigate to "All Scripts" and then manually assign folders
- Maintain current folder view after script creation
- Provide two access points: header button (auto-assignment) and sidebar "+" button

### 1.2 Design Principles

- **User Workflow Continuity**: User stays in their current context (folder view) after creating script
- **Progressive Enhancement**: Extend existing ScriptForm component without breaking changes
- **Consistent UI**: Reuse existing patterns for form opening, state management, and navigation
- **No Schema Changes**: Pure UI enhancement leveraging existing `folder_id` column

---

## 2. Architecture

### 2.1 Component Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  NavBar                                                         │
│  ┌─────────────────────────────────────────────────────────────┐       │
│  │ + Add Script Button (current — no change)        │       │
│  └─────────────────────────────────────────────────────────────┘       │
│           │                                                        │
│           ▼                                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│  ScriptList (page.tsx)                                           │
│  ┌───────────────────────────┐     ┌───────────────────────────────┐ │
│  │ FolderSidebar           │     │ ScriptCards              │ │ │
│  │ - All Scripts         │     │ - Script Title           │ │ │
│  │ - Folder A (selected)  │◀───│ - Script Type           │ │ │
│  │   [+ New Script] NEW! │     │ - Preview              │ │ │
│  │ - Folder B             │     │ - Copy Button          │ │ │
│  └───────────────────────────┘     └───────────────────────────────┘ │
│           │                                                               │
│           │ (currentFolderId)                                           │
│           ▼                                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ScriptForm (shared)                                              │
│  ┌─────────────────────────────────────────────────────────────┐       │
│  │ Title *                                                  │       │
│  │ Script Type *                                            │       │
│  │ Script                                                   │       │
│  │ Task                                                     │       │
│  │ Purpose                                                  │       │
│  │ Note                                                     │       │
│  │ Folder ▼ (pre-filled when folderId prop exists)   │       │
│  │ Tags                                                     │       │
│  │ [Cancel] [Save Script]                                   │       │
│  └─────────────────────────────────────────────────────────────┘       │
│           │                                                        │
│           │ (onSubmit with folder_id)                                │
│           ▼                                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│  Supabase Database                                               │
│  ┌─────────────────────────────────────────────────────────────┐       │
│  │ scripts table                                            │       │
│  │ id, title, script_type, ..., folder_id, ...            │       │
│  └─────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow

```
User clicks "Add Script" (from header or sidebar folder)
    ↓
ScriptForm opens with pre-filled folder_id
    ↓
User fills script details
    ↓
User clicks "Save Script"
    ↓
ScriptForm.onSubmit called with CreateScriptInput (including folder_id)
    ↓
Parent component creates script in Supabase
    ↓
On success: router.refresh() + stay in current view
```

### 2.3 Dependencies

| Component | Depends On | Purpose |
|-----------|-----------|---------|
| ScriptForm | Folder[] type | Available folders for dropdown |
| FolderSidebar | onSelectFolder callback | Pass folder ID for new script creation |
| ScriptList | FolderSidebar, ScriptForm | Orchestrate folder state and script form |

---

## 3. Data Model

### 3.1 Entity Definition

No changes required. Existing types already support the feature:

```typescript
// CreateScriptInput (existing - no changes needed)
export type CreateScriptInput = {
  title: string;
  script_type: ScriptType;
  full_script?: string;
  task?: string;
  purpose?: string;
  note?: string;
  tags?: string[];
  folder_id?: string | null;  // Already exists - this is our key!
};

// Folder (existing - no changes needed)
export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
}
```

### 3.2 Entity Relationships

```
[Folder] 1 ──── N [Script]
   │
   └── 1 ──── N [Folder] (parent-child hierarchy)
```

No changes - this relationship already exists via `scripts.folder_id` foreign key.

### 3.3 Database Schema

**No schema changes required.** The `scripts` table already has:

```sql
CREATE TABLE scripts (
  id UUID PRIMARY KEY,
  title TEXT NOT NULL,
  script_type TEXT NOT NULL,
  full_script TEXT,
  task TEXT,
  purpose TEXT,
  note TEXT,
  tags TEXT[],
  folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
  -- ... other columns
);
```

---

## 4. API Specification

### 4.1 Endpoint List

No new API endpoints needed. Existing Supabase auto-generated CRUD endpoints suffice:

| Method | Path | Usage in this feature |
|--------|------|---------------------|
| GET | /api/scripts | Fetch scripts for current folder |
| POST | /api/scripts | Create new script with folder_id |
| GET | /api/folders | Fetch available folders for dropdown |

### 4.2 Detailed Specification

#### POST /api/scripts (create script with folder)

**Request:**
```json
{
  "title": "New Query Script",
  "script_type": "T-SQL",
  "folder_id": "uuid-of-active-folder",  // NEW: pre-assigned
  "full_script": "SELECT * FROM ...",
  "tags": ["database", "queries"]
}
```

**Response (201 Created):**
```json
{
  "id": "new-uuid",
  "title": "New Query Script",
  "script_type": "T-SQL",
  "folder_id": "uuid-of-active-folder",  // Echoed back
  "created_at": "2026-03-14T16:00:00Z",
  "version_no": 1
}
```

---

## 5. UI/UX Design

### 5.1 Screen Layout

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Script Library                                      [+ Add Script]  │ ← NavBar
├─────────────┬───────────────────────────────────────────────────────┤
│  📁 Folders   │  [Drop scripts here...]                     │
│               │  [🔍 Search...        ]                      │
│  All Scripts  │  [All] [T-SQL] [Python] ...                  │
│  ──────────── │                                              │
│  DB Maint (4)│  ┌──────────────────────────────────────┐   │
│  [+ New]◄───│  │ Script title          [T-SQL]  [Copy] │   │ ← Sidebar NEW button
│  Reporting (2)│  └──────────────────────────────────────┘   │
│  ──────────── │  ...                                         │
│  + New Folder │                                              │
└─────────────┴───────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  New Script                                             [x]           │ ← Modal/Modal-like form
│  ──────────────────────────────────────────────────────────────────── │
│  Title *                                                    │
│  [Enter script title...                              ]        │
│                                                              │
│  Script Type *                                               │
│  [T-SQL ▼]                                                  │
│                                                              │
│  Folder ▼                                                   │ ← Pre-selected!
│  [Database Maintenance ▼]                                      │
│                                                              │
│  [Cancel]                                           [Save]  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.2 User Flow

**Flow 1: Create from Header Button (in Folder Context)**
```
1. User navigates to "Database Maintenance" folder in sidebar
2. User clicks "+ Add Script" button in NavBar header
3. ScriptForm modal opens
4. Folder dropdown shows "Database Maintenance" pre-selected
5. User fills script details
6. User clicks "Save Script"
7. Script is created with folder_id = Database Maintenance's ID
8. Form closes, user remains in "Database Maintenance" folder view
9. New script appears in filtered list
```

**Flow 2: Create from Sidebar "+" Button**
```
1. User navigates to "Database Maintenance" folder in sidebar
2. User clicks "+" icon next to "Database Maintenance" (NEW)
3. ScriptForm modal opens
4. Folder dropdown shows "Database Maintenance" pre-selected
5. User fills script details
6. User clicks "Save Script"
7. Script is created with folder_id = Database Maintenance's ID
8. Form closes, user remains in "Database Maintenance" folder view
9. New script appears in filtered list
```

### 5.3 Component List

| Component | Location | New/Modified | Responsibility |
|-----------|----------|--------------|----------------|
| FolderSidebar | `components/FolderSidebar.tsx` | Modified | Add "[+ New Script]" button per active folder |
| ScriptForm | `components/ScriptForm.tsx` | No change | Already accepts `folderId` prop via `initialValues.folder_id` |
| ScriptList | `components/ScriptList.tsx` | Modified | Pass `selectedFolderId` to form when opening |
| page.tsx | `app/(app)/page.tsx` | No change | Server-side fetch remains same |

---

## 6. Error Handling

### 6.1 Error Code Definition

| Error | Scenario | Handling |
|-------|-----------|-----------|
| Invalid folder_id | Folder was deleted while form was open | Show inline error, allow user to select different folder |
| Network error on save | Supabase connection failed | Show error message, keep form data for retry |
| Folder search mismatch | User searches folders, then creates script | Form stays in memory, folder selection preserved |

### 6.2 Edge Case Handling

| Scenario | Expected Behavior |
|----------|-------------------|
| Folder deleted while form open | Show "Selected folder no longer exists" message in dropdown |
| User switches folder while form is open | Keep user's manual selection OR update to new folder (design choice: update) |
| Creating from "All Scripts" view | Folder dropdown shows "— None (Unfiled) —" as default |
| User changes folder in dropdown | New selection overrides pre-filled value |

---

## 7. Clean Architecture

### 7.1 Layer Structure

| Layer | Files Changed | Responsibility |
|-------|---------------|----------------|
| **Presentation** | `FolderSidebar.tsx`, `ScriptList.tsx` | UI components, state management |
| **Domain** | `types/script.ts` | No changes - types already support feature |
| **Infrastructure** | No changes | Supabase client unchanged |

### 7.2 This Feature's Layer Assignment

| Component | Layer | Location |
|-----------|-------|----------|
| FolderSidebar (modified) | Presentation | `components/FolderSidebar.tsx` |
| ScriptList (modified) | Presentation | `components/ScriptList.tsx` |
| CreateScriptInput (no change) | Domain | `types/script.ts` |

---

## 8. Coding Convention Reference

### 8.1 Naming Conventions

| Target | Convention Applied |
|--------|------------------|
| Component naming | PascalCase: `FolderSidebar`, `ScriptList` |
| Function naming | camelCase: `handleCreateScript`, `setSelectedFolderId` |
| Event handlers | `handle` prefix: `handleSubmit`, `handleFolderClick` |
| State variables | `set` prefix: `showForm`, `folderId` |

### 8.2 Import Order

```typescript
// 1. External libraries
import { useState } from 'react';
import { useRouter } from 'next/navigation';

// 2. Internal absolute imports
import { supabase } from '@/lib/supabase';
import { SCRIPT_TYPES } from '@/lib/constants';

// 3. Type imports
import type { Folder, CreateScriptInput } from '@/types/script';
```

### 8.3 This Feature's Conventions

| Item | Convention Applied |
|------|------------------|
| State management | React useState in parent components |
| Folder ID passing | Props: `selectedFolderId` (from parent) → `folderId` (to form) |
| Error handling | Inline error messages, no alerts |
| Loading states | Spinner + button disabled during save |

---

## 9. Implementation Guide

### 9.1 Implementation Order

1. [ ] Modify `FolderSidebar.tsx` to add "+" button on active folder row
2. [ ] Modify `ScriptList.tsx` to handle new script creation with folder context
3. [ ] Pass `selectedFolderId` when opening script form from header button
4. [ ] Pass `selectedFolderId` when opening script form from sidebar "+" button
5. [ ] Test: Create script from folder view via header button
6. [ ] Test: Create script from folder view via sidebar "+" button
7. [ ] Test: Create script from "All Scripts" view (no pre-selection)
8. [ ] Test: Change folder selection in dropdown before saving

### 9.2 Key Changes

#### A. FolderSidebar.tsx - Add "+" button for active folder

```typescript
// Add new prop to FolderSidebarProps interface
interface FolderSidebarProps {
  // ... existing props
  onCreateScript?: (folderId: string | null) => void;  // NEW
}

// In folder row render (around line 690):
{isSelected && (
  <button
    onClick={() => onCreateScript?.(node.id)}
    className="text-white/80 hover:text-white transition-colors"
    title="Add script to this folder"
  >
    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  </button>
)}
```

#### B. ScriptList.tsx - Handle folder-aware creation

```typescript
// Add state for script form
const [showScriptForm, setShowScriptForm] = useState(false);
const [isCreating, setIsCreating] = useState(false);

// Modify handleCreateScript to accept folderId
async function handleCreateScript(data: CreateScriptInput, folderId?: string | null) {
  setIsCreating(true);

  const { error } = await supabase
    .from('scripts')
    .insert({
      ...data,
      folder_id: folderId ?? null,  // Use provided or null
      created_by: DEFAULT_USER,
      version_no: 1,
    })
    .select('*')
    .single();

  if (!error) {
    router.refresh();
    setShowScriptForm(false);
  }
  setIsCreating(false);
}

// FolderSidebar prop:
<FolderSidebar
  // ... existing props
  onCreateScript={(folderId) => {
    setShowScriptForm(true);
    // Store folderId for pre-filling form
  }}
/>
```

#### C. ScriptForm with pre-filled folder

```typescript
// ScriptForm already supports folder pre-filling via initialValues:
<ScriptForm
  initialValues={{
    title: '',
    script_type: 'T-SQL',
    // ...
    folder_id: currentFolderId,  // Pre-selected folder
  }}
  availableFolders={folders}
  onSubmit={handleSubmit}
  isSubmitting={isSubmitting}
/>
```

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-03-14 | Initial design draft | Claude |

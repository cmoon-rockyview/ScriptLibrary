# Plan: script-preview-modal

## Feature Summary
Clicking a script card in the right panel opens a modal popup that shows a full preview of the script — code, metadata, and quick actions — without navigating away from the list.

## User Story
As a user, I want to click a script card to see the full script code and details in a popup so I can quickly review a script without leaving the list page.

## Requirements
- Clicking a script card opens a centered modal overlay
- Modal displays: title, script type badge, purpose, task, note, tags, full_script code, updated date, version
- Code is shown in a scrollable monospace block with syntax-friendly formatting
- Modal has a Copy button for the code
- Modal has an "Edit" button that navigates to the detail/edit page
- Modal closes via: X button, Escape key, or clicking the backdrop
- Existing drag-to-folder behavior on the card is preserved

## Affected Files
- `components/ScriptPreviewModal.tsx` — new modal component
- `components/ScriptCard.tsx`       — add `onPreview` prop; card click opens modal
- `components/ScriptList.tsx`       — add `previewScript` state; render modal

## Acceptance Criteria
- [ ] Clicking a script card opens the preview modal
- [ ] Modal shows title, type, purpose, task, note, tags, full script code
- [ ] Code is monospaced and scrollable
- [ ] Copy button copies the code
- [ ] Edit button navigates to /scripts/[id]/edit
- [ ] Escape key and backdrop click close the modal
- [ ] Drag-to-sidebar still works (drag does not open modal)

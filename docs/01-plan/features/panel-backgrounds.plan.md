# Plan: panel-backgrounds

## Feature Summary
Give the left sidebar panel and the right script content panel visually distinct background colors so users can immediately tell the two areas apart.

## User Story
As a user, I want the left and right panels to have different backgrounds so the layout feels clearly structured and easy to navigate.

## Requirements
- Left panel: subtle, slightly tinted background (cooler/darker than the page)
- Right panel: lighter, near-white background (brighter content area feel)
- Both panels: matching rounded corners and consistent padding
- Dark mode: appropriate counterparts for both panels
- The divider drag handle should visually separate the two colored areas

## Scope
- **In scope**: Background color + border-radius + padding on `<aside>` and the right `<div>` in `ScriptList.tsx`
- **Out of scope**: Changing the global page background, NavBar colors

## Affected Files
- `components/ScriptList.tsx` — add background/padding/radius classes to the two panel elements

## Acceptance Criteria
- [ ] Left panel has a distinct background different from the right
- [ ] Right panel has a lighter background
- [ ] Both panels have rounded corners
- [ ] Dark mode looks good on both panels
- [ ] Divider is visually between the two colored surfaces

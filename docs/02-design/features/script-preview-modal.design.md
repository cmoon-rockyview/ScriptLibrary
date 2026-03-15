# Design: script-preview-modal

## Component: ScriptPreviewModal

### Props
```tsx
interface ScriptPreviewModalProps {
  script: Script;
  onClose: () => void;
}
```

### Structure
```
fixed inset-0 z-50 backdrop (bg-black/50 backdrop-blur-sm)
  └─ centered panel (max-w-3xl, max-h-[90vh], overflow-y-auto)
       ├─ Header row: type badge + title + X close button
       ├─ Meta row: updated date, version badge
       ├─ Purpose / Task / Note sections (if present)
       ├─ Tags row (if any)
       ├─ Code block: <pre> with horizontal + vertical scroll, monospace
       └─ Footer: Copy button + Edit button
```

### Escape key handling
```tsx
useEffect(() => {
  function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}, [onClose]);
```

## ScriptCard changes

Add `onPreview` prop:
```tsx
interface ScriptCardProps {
  script: Script;
  onPreview: (script: Script) => void;
}
```

Make the outer div respond to click for preview — but NOT during drag.
Use a `isDragging` ref to distinguish drag from click:
```tsx
const isDragging = useRef(false);

onDragStart: isDragging.current = true
onDragEnd:   isDragging.current = false

onClick on outer div:
  if (!isDragging.current) onPreview(script);
```

Keep CopyButton with `e.stopPropagation()` so copy doesn't open modal.

## ScriptList changes

```tsx
const [previewScript, setPreviewScript] = useState<Script | null>(null);

// In JSX:
{previewScript && (
  <ScriptPreviewModal script={previewScript} onClose={() => setPreviewScript(null)} />
)}

// Pass to ScriptCard:
<ScriptCard key={script.id} script={script} onPreview={setPreviewScript} />
```

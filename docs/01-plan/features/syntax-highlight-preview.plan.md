# Plan: syntax-highlight-preview

## Feature Summary
Replace the plain `<pre>` code block in ScriptPreviewModal with syntax-highlighted rendering using the already-installed `react-syntax-highlighter` package.

## Requirements
- Syntax highlighting applied to the script code in the preview modal
- Language auto-detected from script_type field
- Theme matches the dark code block style (oneDark or similar dark theme)
- No new dependencies needed (react-syntax-highlighter already in package.json)

## Language Map
| ScriptType | Highlighter language |
|---|---|
| T-SQL, PL/SQL, MySQL | sql |
| Python | python |
| PowerShell | powershell |
| Bash | bash |
| Other | text |

## Affected Files
- `components/ScriptPreviewModal.tsx` — replace `<pre>` with `<SyntaxHighlighter>`

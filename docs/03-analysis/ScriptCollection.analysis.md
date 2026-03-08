# Gap Analysis: ScriptCollection

**Feature**: ScriptCollection (script-library-mvp + authentication)
**Phase**: Check
**Date**: 2026-03-07
**Analyst**: Claude Code (gap-detector)
**References**:
- `docs/02-design/features/script-library-mvp.design.md`
- `docs/02-design/features/authentication.design.md`

---

## Summary

| Feature | Matched | Gaps | Match Rate |
|---------|---------|------|------------|
| script-library-mvp | 10 / 13 criteria | 3 gaps | ~77% |
| authentication | 10 / 10 criteria | 0 gaps | ~100% |
| **Combined** | **20 / 23** | **3 gaps** | **~87%** |

---

## Authentication Feature — ✅ 100% Match

All 10 acceptance criteria from `authentication.design.md` are implemented correctly.

| AC | Criteria | Status |
|----|----------|--------|
| AC-01 | Register with email + password | ✅ `app/(auth)/register/page.tsx` |
| AC-02 | Login with email + password | ✅ `app/(auth)/login/page.tsx` |
| AC-03 | Invalid credentials show error | ✅ Inline error state |
| AC-04 | Unauthenticated → redirect to `/login` | ✅ `middleware.ts` |
| AC-05 | After login → redirect to `/` | ✅ `router.push('/')` in login page |
| AC-06 | NavBar shows email + Sign Out | ✅ `NavBar.tsx` + `SignOutButton.tsx` |
| AC-07 | Sign Out clears session → `/login` | ✅ `SignOutButton.tsx` |
| AC-08 | `created_by`/`updated_by` = real email | ✅ new/edit pages use `supabase.auth.getUser()` |
| AC-09 | Old `'local_user'` records display OK | ✅ Column stays TEXT, no schema change |
| AC-10 | Session persists across refresh | ✅ `@supabase/ssr` cookie-based session |

**Additional implementation notes (auth):**
- ✅ `lib/supabase.ts` correctly uses `createBrowserClient` (not old `createClient`)
- ✅ `lib/supabase-server.ts` — correct server-side factory, matches design
- ✅ `lib/supabase-middleware.ts` — correct middleware factory with cookie read/write
- ✅ Route groups `(app)/` and `(auth)/` match the layout architecture in §6
- ✅ `middleware.ts` uses `getUser()` (not `getSession()`) as required

---

## Script Library MVP — 77% Match (3 gaps found)

### ✅ Matched Criteria

| AC | Criteria | Status |
|----|----------|--------|
| AC-01 | Add new script | ✅ `ScriptForm` + Create page + Supabase insert |
| AC-02 | Edit script; version increments | ✅ `ScriptForm` + Edit page + `version_no + 1` |
| AC-03 | Soft delete; disappears from list | ✅ `DeleteConfirmDialog` + `is_deleted = true` |
| AC-04 | Search by title, type, purpose, note, tags | ✅ Client-side filter in `ScriptList` |
| AC-05 | View with syntax highlighting | ✅ `ScriptPreview` + `react-syntax-highlighter` |
| AC-06 | One-click copy with confirmation | ✅ `CopyButton` + "Copied!" state |
| AC-07 | Script types constrained | ✅ Dropdown + DB `CHECK` constraint |
| AC-08 | No hardcoded credentials | ✅ `lib/supabase.ts` reads from `process.env.*` |
| AC-09 | Runs locally | ✅ Standard `npm run dev` setup |
| AC-10 | Vercel-ready | ✅ `NEXT_PUBLIC_*` env vars |

---

### ❌ GAP 1 — CRITICAL: `task` Column Missing from `supabase/schema.sql`

**Severity**: Critical
**Impact**: Database mismatch — fresh deployments will fail

**What the design says**: The `script-library-mvp.design.md` does not define a `task` field at all. The schema in §2.1 includes: `title`, `script_type`, `full_script`, `purpose`, `note`, `tags`, `created_by`, `updated_by`, `created_at`, `updated_at`, `version_no`, `is_deleted`.

**What the implementation has**: A `task` field was added beyond the design:

- `types/script.ts` line 34: `task: string | null`
- `types/script.ts` line 58: `task?: string` in `CreateScriptInput`
- `types/script.ts` line 74: `task?: string` in `UpdateScriptInput`
- `components/ScriptForm.tsx` lines 47, 67, 104: Task form field
- `app/(app)/page.tsx` line 33: `task` selected from Supabase
- `app/(app)/scripts/new/page.tsx` line 47: `task` inserted to Supabase
- `app/(app)/scripts/[id]/page.tsx` lines 97-105: Task displayed on detail page

**`supabase/schema.sql`**: Does NOT contain a `task` column.

**Risk**: If the schema.sql is run on a new Supabase project, the `task` column will not exist. All queries that select or insert `task` will fail with a column-not-found error.

**Fix required**: Add `task TEXT` to `supabase/schema.sql` (between `full_script` and `purpose`).

---

### ❌ GAP 2 — MODERATE: `task` Field Not Documented in Design Document

**Severity**: Moderate
**Impact**: Design document is out of sync with implementation

The `script-library-mvp.design.md` does not mention the `task` field anywhere:
- Not in §2.1 SQL schema
- Not in §2.2 TypeScript interface
- Not in §6.3 Create/Edit page form design
- Not in §7.3 / §7.4 Supabase query examples

**Fix required**: Update `script-library-mvp.design.md` to add `task TEXT` to the schema, add `task: string | null` to the TypeScript interface, and add the Task input to the form design mockup.

---

### ❌ GAP 3 — MINOR: `MySQL` Script Type Added Without Design Update

**Severity**: Minor
**Impact**: Design document does not reflect the actual allowed values

**Design says** (`script-library-mvp.design.md` §2.1 and §2.2):
```
'T-SQL' | 'PL/SQL' | 'Python' | 'PowerShell' | 'Bash' | 'Other'
```

**Implementation has** (`types/script.ts` line 20 and `supabase/schema.sql` line 34):
```
'T-SQL' | 'PL/SQL' | 'MySQL' | 'Python' | 'PowerShell' | 'Bash' | 'Other'
```

Both the TypeScript type and the database `CHECK` constraint have been updated consistently — this is not a runtime bug. However, the design document still shows the old list.

**Fix required**: Update `script-library-mvp.design.md` §2.1 and §2.2 to include `'MySQL'`.

---

## Additional Implementation Deviations (Not Gaps)

These are implementation choices that deviate from the design but work correctly and are arguably improvements:

| Item | Design | Implementation | Assessment |
|------|--------|----------------|------------|
| Filter UI | `ScriptTypeFilter` dropdown | Tab-based filter in `ScriptList` | Better UX; `ScriptTypeFilter.tsx` exists but unused |
| ScriptDetailActions | Not documented | Separate client component for Edit/Delete | Good pattern (Server/Client split) |
| `full_script` select on list page | Design §7.1 selects partial columns | Implementation selects `full_script` too | Minor overhead; no functional impact |
| Search does not include `task` field | N/A (task not in design) | `ScriptList` search omits `task` | Should be added when GAP 1 is fixed |

---

## Files to Fix

### 1. `supabase/schema.sql` — Add `task` column (CRITICAL)

```sql
-- Add after full_script column:
task          TEXT,
```

### 2. `docs/02-design/features/script-library-mvp.design.md` — Update design

Sections to update:
- §2.1 SQL schema — add `task TEXT`
- §2.2 TypeScript interface — add `task: string | null` to `Script`, `task?: string` to `CreateScriptInput` and `UpdateScriptInput`
- §6.3 Form design mockup — add Task field between Script and Purpose
- §7.3 / §7.4 — add `task` to insert/update query examples
- §2.1 — update `script_type` CHECK to include `'MySQL'`
- §2.2 — update `ScriptType` to include `'MySQL'`

### 3. `components/ScriptList.tsx` — Include `task` in search filter

```typescript
// Add task to the search filter:
(script.task ?? '').toLowerCase().includes(term) ||
```

---

## Recommended Next Steps

Since the match rate is **~87%** (below 90%), the following fixes are needed before this can be considered complete:

1. **Fix `supabase/schema.sql`** — add the `task` column (critical, prevents new deployments)
2. **Update design document** — sync with actual implementation
3. **Update search filter** — include `task` in `ScriptList` search

After fixes, re-run gap analysis to verify ≥ 90% match rate.

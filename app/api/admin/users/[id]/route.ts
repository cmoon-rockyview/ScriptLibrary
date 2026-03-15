/**
 * app/api/admin/users/[id]/route.ts
 *
 * API Route Handler — Toggle a user's enabled/disabled status.
 *
 * Method : PATCH
 * URL    : /api/admin/users/{userId}
 * Body   : { "action": "enable" | "disable" }
 *
 * Success response:  200  { success: true }
 * Error responses:
 *   400  { error: "..." }   — bad request (invalid action, self-disable attempt)
 *   403  { error: "Forbidden" }  — caller is not the admin
 *   500  { error: "..." }   — Supabase Admin API error
 *
 * Security model (three checks, in order):
 *   1. Read the caller's session from the HTTP cookie — if no valid session or
 *      the email is not ADMIN_EMAIL → return 403.
 *   2. Validate the action value is "enable" or "disable" → return 400 if invalid.
 *   3. Block the admin from disabling their own account → return 400 if self-target.
 *
 * How ban/unban works:
 *   Supabase Auth has a built-in "ban" mechanism controlled by ban_duration:
 *     'none'     → remove ban (user can log in again)
 *     '876000h'  → ban for 100 years (effectively permanent for our purposes)
 *   When a user is banned, their next request through middleware.ts will fail
 *   getUser() validation, and middleware will redirect them to /login.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { createSupabaseAdminClient } from '@/lib/supabase-admin';
import { ADMIN_EMAIL } from '@/lib/constants';


export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {

  // ── Check 1: Verify the caller is the admin ──────────────────────────────
  //
  // We read the caller's session from the cookie — this is the same mechanism
  // used by all other server-side pages. We use the regular anon-key client
  // (createSupabaseServerClient) for this check because we only need to verify
  // the caller's identity, not perform admin operations yet.
  const supabase = createSupabaseServerClient();
  const { data: { user: callerUser }, error: authError } = await supabase.auth.getUser();

  if (authError || !callerUser || callerUser.email !== ADMIN_EMAIL) {
    // Not authenticated or not the admin — refuse the request
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // ── Check 2: Parse and validate the action from the request body ─────────
  let action: string;
  try {
    const body = await request.json();
    action = body.action;
  } catch {
    return NextResponse.json({ error: 'Invalid request body — expected JSON' }, { status: 400 });
  }

  if (action !== 'enable' && action !== 'disable') {
    return NextResponse.json(
      { error: 'action must be "enable" or "disable"' },
      { status: 400 }
    );
  }

  // ── Check 3: Prevent admin from disabling their own account ─────────────
  //
  // params.id is the target user's UUID (from the URL path).
  // callerUser.id is the admin's UUID.
  // If they match, the admin is trying to disable themselves — block it.
  if (params.id === callerUser.id) {
    return NextResponse.json(
      { error: 'You cannot disable your own account' },
      { status: 400 }
    );
  }

  // ── Perform the ban / unban via the Admin API ────────────────────────────
  //
  // The admin client uses the service_role key, which is the only key that
  // can call supabase.auth.admin.updateUserById().
  //
  // ban_duration values:
  //   'none'    → removes any active ban (enables the user)
  //   '876000h' → bans for 100 years (100 * 365 * 24 = 876,000 hours)
  const adminClient = createSupabaseAdminClient();
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    params.id,
    { ban_duration: action === 'disable' ? '876000h' : 'none' }
  );

  if (updateError) {
    // Log the error server-side (visible in Vercel logs / terminal) but do not
    // leak internal details to the client — just forward the message.
    console.error('[admin/users] updateUserById error:', updateError);
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // Success — the client (UserActionButton) will update the UI locally
  return NextResponse.json({ success: true });
}

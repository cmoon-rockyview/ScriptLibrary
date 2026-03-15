/**
 * app/(admin)/admin/users/page.tsx
 *
 * Admin User Management Page (route: /admin/users).
 *
 * Only the administrator account can reach this page — the (admin)/layout.tsx
 * above this component redirects any non-admin user to / before this renders.
 *
 * This is a Server Component. It fetches the full list of registered users
 * directly from Supabase's Auth Admin API (using the service_role key) before
 * sending any HTML to the browser. The service_role key never leaves the server.
 *
 * What is displayed per user:
 *   - Email address
 *   - Account status badge (Active or Disabled)
 *   - Account creation date
 *   - Last sign-in date (or "—" if never signed in)
 *   - Enable / Disable action button (hidden for the admin's own row)
 *
 * The UserActionButton component (Client Component) handles the toggle request
 * so the table updates instantly without a full page reload.
 */

import { createSupabaseAdminClient } from '@/lib/supabase-admin';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ADMIN_EMAIL } from '@/lib/constants';
import UserActionButton from '@/components/admin/UserActionButton';


// ─────────────────────────────────────────────────────────────────────────────
// Helper: isUserBanned
//
// Returns true if the user is currently banned (their ban_until date is in
// the future). Supabase sets banned_until to a far-future date when banning,
// and to null (or a past date) when unbanning.
// ─────────────────────────────────────────────────────────────────────────────
function isUserBanned(bannedUntil: string | null | undefined): boolean {
  if (!bannedUntil) return false;
  return new Date(bannedUntil) > new Date();
}


// ─────────────────────────────────────────────────────────────────────────────
// Helper: formatDate
//
// Converts an ISO 8601 date string (e.g. "2026-03-14T10:00:00Z") into a
// readable local date like "Mar 14, 2026". Returns "—" for null / undefined
// (e.g. when a user has never signed in).
// ─────────────────────────────────────────────────────────────────────────────
function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year:  'numeric',
    month: 'short',
    day:   'numeric',
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// Page Component
// ─────────────────────────────────────────────────────────────────────────────
export default async function AdminUsersPage() {

  // Fetch the admin's own user object so we can identify their row in the table
  // and prevent them from disabling their own account.
  const serverSupabase = createSupabaseServerClient();
  const { data: { user: adminUser } } = await serverSupabase.auth.getUser();

  // Fetch all registered users using the Admin API.
  // The admin client uses the service_role key — this bypasses RLS and can
  // read auth.users, which is inaccessible to the regular anon-key client.
  const adminClient = createSupabaseAdminClient();
  const { data: { users }, error } = await adminClient.auth.admin.listUsers({
    perPage: 1000,   // Fetch up to 1,000 users (more than enough for this app's scale)
  });

  // If the Admin API call fails, show a simple error message.
  // This usually means SUPABASE_SERVICE_ROLE_KEY is missing or incorrect.
  if (error) {
    return (
      <div className="max-w-5xl mx-auto py-8">
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          <strong>Failed to load users:</strong> {error.message}
          <p className="mt-1 text-xs text-red-500">
            Check that SUPABASE_SERVICE_ROLE_KEY is set correctly in your environment variables.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">

      {/* ── Page header ────────────────────────────────────────────────── */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="text-sm text-slate-500 mt-1">
          {users.length} registered {users.length === 1 ? 'user' : 'users'}.
          Disabled accounts cannot log in and are immediately signed out.
        </p>
      </div>

      {/* ── User table ─────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">

          {/* Table header */}
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[35%]">
                Email
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[15%]">
                Status
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[18%]">
                Joined
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[18%]">
                Last Sign-in
              </th>
              <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-[14%]">
                Action
              </th>
            </tr>
          </thead>

          {/* Table body — one row per user */}
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => {
              const banned = isUserBanned(user.banned_until);

              // isSelf: true when this row represents the admin's own account.
              // The admin cannot disable themselves — their row shows no action button.
              const isSelf = user.email === ADMIN_EMAIL;

              return (
                <tr key={user.id} className="hover:bg-slate-50/50 transition-colors">

                  {/* ── Email ─────────────────────────────────────────── */}
                  <td className="px-6 py-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      {/* Avatar circle showing the first letter of the email */}
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0 ${
                        isSelf
                          ? 'bg-gradient-to-br from-amber-500 to-orange-500'
                          : 'bg-gradient-to-br from-violet-500 to-purple-600'
                      }`}>
                        {(user.email ?? '?').charAt(0).toUpperCase()}
                      </div>

                      <span className="truncate">{user.email ?? '(no email)'}</span>

                      {/* "Admin (you)" badge on the admin's own row */}
                      {isSelf && (
                        <span className="text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full flex-shrink-0">
                          Admin (you)
                        </span>
                      )}
                    </div>
                  </td>

                  {/* ── Status badge ──────────────────────────────────── */}
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      banned
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      {/* Coloured dot */}
                      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        banned ? 'bg-rose-500' : 'bg-emerald-500'
                      }`} />
                      {banned ? 'Disabled' : 'Active'}
                    </span>
                  </td>

                  {/* ── Joined date ───────────────────────────────────── */}
                  <td className="px-6 py-4 text-slate-500">
                    {formatDate(user.created_at)}
                  </td>

                  {/* ── Last sign-in ──────────────────────────────────── */}
                  <td className="px-6 py-4 text-slate-500">
                    {formatDate(user.last_sign_in_at)}
                  </td>

                  {/* ── Action button ─────────────────────────────────── */}
                  <td className="px-6 py-4 text-right">
                    {isSelf ? (
                      // No action button for the admin's own row
                      <span className="text-xs text-slate-400 italic">—</span>
                    ) : (
                      // UserActionButton is a Client Component — it handles the
                      // fetch call to /api/admin/users/[id] on click
                      <UserActionButton
                        userId={user.id}
                        initiallyDisabled={banned}
                      />
                    )}
                  </td>

                </tr>
              );
            })}
          </tbody>

        </table>

        {/* Empty state — shown when there are no registered users at all */}
        {users.length === 0 && (
          <div className="text-center py-16 text-slate-400">
            <p className="text-sm">No registered users found.</p>
          </div>
        )}

      </div>
    </div>
  );
}

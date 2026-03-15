/**
 * components/admin/UserActionButton.tsx
 *
 * Enable / Disable toggle button for a single row in the admin user table.
 *
 * This is a Client Component because it:
 *   - Manages local state (loading, error, current disabled status) with useState
 *   - Sends a PATCH request to /api/admin/users/[id] when clicked
 *   - Updates the button label immediately after a successful response
 *     (so the admin gets instant feedback without a full page reload)
 *
 * How it works:
 *   1. The parent page (Server Component) passes the user's initial status.
 *   2. On click, this component calls the API route to ban or unban the user.
 *   3. On success, it flips the local "isDisabled" state so the button
 *      changes from "Disable" → "Enable" (or vice versa) right away.
 *   4. On failure, a short error message appears below the button.
 *
 * Props:
 *   userId             — the Supabase Auth UUID of the user to toggle
 *   initiallyDisabled  — true if the user is currently banned; false if active
 */

'use client';

import { useState } from 'react';

interface UserActionButtonProps {
  userId:            string;
  initiallyDisabled: boolean;
}

export default function UserActionButton({ userId, initiallyDisabled }: UserActionButtonProps) {
  // Local copy of the user's disabled state.
  // Starts with the value the server passed in, then flips on successful toggle.
  const [isDisabled, setIsDisabled] = useState(initiallyDisabled);

  // True while the fetch request is in flight — disables the button to prevent
  // double-clicks and shows a loading label.
  const [loading, setLoading] = useState(false);

  // Holds the last error message from a failed API call.
  // Cleared at the start of each new attempt.
  const [error, setError] = useState('');

  async function handleToggle() {
    setLoading(true);
    setError('');

    // Determine the intended action based on the CURRENT state:
    // If the user is disabled → we want to enable them, and vice versa.
    const action = isDisabled ? 'enable' : 'disable';

    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method:  'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ action }),
      });

      if (res.ok) {
        // Success — flip the local state so the button text updates immediately
        setIsDisabled(!isDisabled);
      } else {
        // The server returned an error — show the message from the response body
        const body = await res.json();
        setError(body.error ?? 'Action failed. Please try again.');
      }
    } catch {
      // Network failure (no internet, server down, etc.)
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">

      <button
        onClick={handleToggle}
        disabled={loading}
        className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
          isDisabled
            // User is currently disabled → show green "Enable" button
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            // User is currently active → show red "Disable" button
            : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
        }`}
      >
        {loading ? 'Working…' : isDisabled ? 'Enable' : 'Disable'}
      </button>

      {/* Error message — only shown when the last toggle attempt failed */}
      {error && (
        <span className="text-xs text-rose-600 max-w-[140px] text-right leading-snug">
          {error}
        </span>
      )}

    </div>
  );
}

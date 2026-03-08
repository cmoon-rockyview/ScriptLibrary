/**
 * app/(auth)/login/page.tsx
 *
 * The Login Page (route: "/login").
 *
 * Allows an existing user to sign in with their email and password.
 * Uses Supabase Auth's signInWithPassword() method.
 *
 * On success: redirects to "/" (the script list).
 * On failure: shows the error message from Supabase (e.g. "Invalid login credentials").
 *
 * This is a Client Component because it:
 *   - Manages form state (email, password, error, loading)
 *   - Calls supabase.auth.signInWithPassword() from the browser
 *   - Uses useRouter for navigation after login
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();

  // Form field state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // UI state
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Attempt to sign in with the provided email and password.
      // Supabase validates the credentials and returns an error if they are wrong.
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        // Show the error message to the user (e.g. "Invalid login credentials")
        setError(authError.message);
        return;
      }

      // Login succeeded — navigate to the home page.
      // router.refresh() forces Next.js to re-run server components with the new session.
      router.push('/');
      router.refresh();

    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
      <h2 className="text-lg font-semibold text-slate-900 mb-6">Sign in to your account</h2>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">

        {/* Email field */}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
            className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        {/* Password field */}
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
            className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        {/* Error message — shown only when an error occurs */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
        >
          {isLoading ? 'Signing in...' : 'Sign In'}
        </button>

      </form>

      {/* Link to registration page */}
      <p className="text-sm text-slate-500 text-center mt-6">
        Don&apos;t have an account?{' '}
        <Link href="/register" className="text-indigo-600 hover:text-indigo-700 font-medium">
          Register
        </Link>
      </p>
    </div>
  );
}

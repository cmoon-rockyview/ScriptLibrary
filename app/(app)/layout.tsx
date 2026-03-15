/**
 * app/(app)/layout.tsx
 *
 * Layout for all protected application pages.
 *
 * This layout wraps every page under the (app) route group:
 *   / (script list), /scripts/new, /scripts/[id], /scripts/[id]/edit
 *
 * It provides:
 *   - The NavBar (sticky top navigation with user email + sign out)
 *   - A centered content wrapper with consistent horizontal padding
 *
 * The (app) folder is a Next.js "route group" — the parentheses mean this
 * folder only affects layout nesting, not the URL structure.
 * Pages here are accessible at /, /scripts/new, etc. — not /app/scripts/new.
 *
 * Middleware (middleware.ts) ensures only authenticated users reach these pages.
 * If the user is not logged in, they are redirected to /login before this layout renders.
 */

import NavBar from '@/components/NavBar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* NavBar is a Server Component — reads session on the server */}
      <NavBar />

      {/* Page content — each page renders inside this wrapper */}
      <main className="min-h-screen max-w-7xl mx-auto px-4 sm:px-6 pt-1 pb-3 bg-gradient-to-br from-slate-50 via-white to-fuchsia-50/20 dark:from-slate-950 dark:via-slate-900 dark:to-accent-950/20 transition-colors duration-300">
        {children}
      </main>
    </>
  );
}

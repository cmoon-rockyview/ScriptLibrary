/**
 * app/(auth)/layout.tsx
 *
 * Layout for authentication pages: /login and /register.
 *
 * This layout provides a simple centered card design — no NavBar, no sidebar.
 * The user is not yet authenticated, so showing the full app chrome would be misleading.
 *
 * The (auth) folder name is a Next.js "route group". The parentheses mean this
 * folder only affects layout nesting — it does NOT appear in the URL.
 * Pages here are accessible at /login and /register, not /auth/login.
 */

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      {/*
        Centered card container.
        All auth pages (login, register) render inside this card.
      */}
      <div className="w-full max-w-sm">
        {/* App name above the card */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Script Library
          </h1>
          <p className="text-sm text-slate-500 mt-1">Your personal code snippet vault</p>
        </div>

        {/* The login or register form renders here */}
        {children}
      </div>
    </div>
  );
}

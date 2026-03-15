/**
 * app/layout.tsx
 *
 * Root Layout — the outermost shell for the entire application.
 *
 * After adding authentication, this root layout only provides:
 *   - The HTML document structure (html + body)
 *   - Global font (Inter)
 *   - Global CSS (Tailwind)
 *
 * It does NOT include NavBar or any page chrome.
 * Instead, two child layouts handle that:
 *   - app/(auth)/layout.tsx  → login/register pages (centered card, no NavBar)
 *   - app/(app)/layout.tsx   → protected pages (NavBar + content wrapper)
 *
 * The (auth) and (app) folder names are "route groups" — the parentheses tell
 * Next.js to use these folders for layout nesting only, not as URL segments.
 * So /login stays /login, not /auth/login.
 */

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Script Library',
  description: 'A personal library for storing and managing code scripts',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} antialiased bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-300`}>
        {/* Runs synchronously before any content renders to prevent flash of wrong theme.
            Must be in <body>, not <head>, in Next.js App Router. */}
        {/* Runs synchronously before paint to prevent flash of wrong theme/color.
            Also restores the saved color theme (data-color-theme attribute). */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var s=localStorage.getItem('theme');if(s==='dark'||(s===null&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark')}var c=localStorage.getItem('colorTheme');if(c){document.documentElement.setAttribute('data-color-theme',c)}})()` }} />
        {children}
      </body>
    </html>
  );
}

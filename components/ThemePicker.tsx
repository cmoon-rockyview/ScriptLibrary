/**
 * components/ThemePicker.tsx
 *
 * A palette icon button in the NavBar that lets the user choose from 6 color themes.
 * Selecting a theme:
 *   1. Sets data-color-theme on <html> → CSS custom properties pick up the new values
 *   2. Saves the choice to localStorage so it survives page reloads
 *      (the init script in app/layout.tsx restores it before first paint)
 *
 * This is a Client Component because it reads/writes localStorage and mutates the DOM.
 */

'use client';

import { useState, useEffect, useRef } from 'react';
import { THEMES } from '@/lib/themes';

export default function ThemePicker() {
  const [activeTheme, setActiveTheme] = useState('violet');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync with whatever the init script already applied on load
  useEffect(() => {
    const saved = localStorage.getItem('colorTheme') ?? 'violet';
    setActiveTheme(saved);
  }, []);

  // Close the dropdown when the user clicks outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function selectTheme(themeId: string) {
    setActiveTheme(themeId);
    document.documentElement.setAttribute('data-color-theme', themeId);
    localStorage.setItem('colorTheme', themeId);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">

      {/* Trigger button */}
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-center w-9 h-9 rounded-xl text-slate-500 dark:text-slate-400 hover:text-accent-600 dark:hover:text-accent-400 hover:bg-accent-50 dark:hover:bg-accent-900/30 transition-all duration-200"
        title="Change color theme"
        aria-label="Change color theme"
      >
        {/* Palette icon */}
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-3 flex flex-col gap-1 min-w-[160px]">
          <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1 mb-1">
            Color Theme
          </p>
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              onClick={() => selectTheme(theme.id)}
              className={`flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-left text-sm transition-colors ${
                activeTheme === theme.id
                  ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {/* Color swatch */}
              <span
                className="w-4 h-4 rounded-full flex-shrink-0 ring-2 ring-white dark:ring-slate-900 shadow-sm"
                style={{ background: theme.swatch }}
              />
              {theme.name}
              {/* Checkmark for active theme */}
              {activeTheme === theme.id && (
                <svg className="ml-auto w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

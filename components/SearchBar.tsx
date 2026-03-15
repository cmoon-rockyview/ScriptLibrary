/**
 * components/SearchBar.tsx
 *
 * A text input for searching scripts. Uses debouncing to avoid
 * filtering on every single keystroke — it waits until the user
 * stops typing for 300ms before calling the search callback.
 *
 * Props:
 *   onSearch — callback function called with the current search term
 *              whenever the user types (after debounce delay)
 *
 * Usage:
 *   <SearchBar onSearch={(term) => setSearchTerm(term)} />
 *
 * What is debouncing?
 *   Without debouncing, typing "auth" rapidly fires 4 separate filter calls:
 *   "a" → "au" → "aut" → "auth". This is wasteful.
 *   With debouncing, only the final value "auth" triggers the callback
 *   because the timer resets on each keystroke and only fires after a pause.
 *
 * This must be a Client Component ('use client') because it uses useState
 * and useEffect, which are React hooks only available in the browser.
 */

'use client';

import { useState, useEffect } from 'react';

interface SearchBarProps {
  onSearch: (term: string) => void;
}

export default function SearchBar({ onSearch }: SearchBarProps) {
  // `value` is the raw input text shown in the text box
  const [value, setValue] = useState('');

  // useEffect runs whenever `value` changes.
  // We set a 300ms timer, and if `value` changes again before 300ms,
  // we cancel the previous timer (via the cleanup function).
  useEffect(() => {
    // Set a timer to call onSearch after 300ms of no typing
    const timer = setTimeout(() => {
      onSearch(value);
    }, 300);

    // Cleanup: cancel the timer if value changes before 300ms has passed
    return () => clearTimeout(timer);
  }, [value, onSearch]);

  return (
    <div className="relative flex-1 group">
      {/* Search icon inside the input field */}
      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
        <svg
          className="h-5 w-5 text-slate-400 group-focus-within:text-accent-500 transition-colors duration-200"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
      </div>

      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search scripts by title, type, purpose, note, or tags..."
        className="w-full pl-12 pr-5 py-3 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 text-slate-900 dark:text-slate-100 shadow-sm focus:shadow-md focus:shadow-accent-500/10 transition-all duration-200"
        aria-label="Search scripts"
      />
      {/* Clear button */}
      {value && (
        <button
          type="button"
          onClick={() => setValue('')}
          className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

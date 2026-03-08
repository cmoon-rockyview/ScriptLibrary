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
    <div className="relative flex-1">
      {/* Search icon inside the input field */}
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <svg
          className="h-4 w-4 text-gray-400"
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
        className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white placeholder:text-slate-400 text-slate-900 transition-all"
        aria-label="Search scripts"
      />
    </div>
  );
}

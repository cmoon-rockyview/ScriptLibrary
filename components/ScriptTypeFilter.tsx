/**
 * components/ScriptTypeFilter.tsx
 *
 * A dropdown (select) that lets the user filter scripts by their type.
 * Selecting "All Types" clears the type filter.
 *
 * Props:
 *   value    — the currently selected script type (or empty string for "All")
 *   onChange — callback function called with the selected value when the user picks one
 *
 * Usage:
 *   <ScriptTypeFilter value={typeFilter} onChange={(type) => setTypeFilter(type)} />
 *
 * This is a Client Component because it uses an onChange event handler.
 */

'use client';

import { SCRIPT_TYPES } from '@/lib/constants';

interface ScriptTypeFilterProps {
  value: string;
  onChange: (value: string) => void;
}

export default function ScriptTypeFilter({ value, onChange }: ScriptTypeFilterProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-700 cursor-pointer"
      aria-label="Filter by script type"
    >
      {/* Default option — clears the filter */}
      <option value="">All Types</option>

      {/* One option for each supported script type */}
      {SCRIPT_TYPES.map((type) => (
        <option key={type} value={type}>
          {type}
        </option>
      ))}
    </select>
  );
}

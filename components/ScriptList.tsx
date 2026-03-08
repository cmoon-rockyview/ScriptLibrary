/**
 * components/ScriptList.tsx
 *
 * The main content area of the Script List page.
 * - Tabs across the top filter by script type (only shows types that exist in the data)
 * - Search bar filters within the active tab
 * - Compact ScriptCard rows for the results
 */

'use client';

import { useState, useMemo, useCallback } from 'react';
import SearchBar from '@/components/SearchBar';
import ScriptCard from '@/components/ScriptCard';
import type { Script } from '@/types/script';
import type { ScriptType } from '@/types/script';

interface ScriptListProps {
  initialScripts: Script[];
}

export default function ScriptList({ initialScripts }: ScriptListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<ScriptType | 'All'>('All');

  const handleSearch = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  // Build the list of tabs: "All" + only the types that actually exist in the data
  const tabs = useMemo(() => {
    const typesInData = Array.from(
      new Set(initialScripts.map((s) => s.script_type))
    ).sort() as ScriptType[];
    return ['All' as const, ...typesInData];
  }, [initialScripts]);

  // Count scripts per tab for the badge
  const countByType = useMemo(() => {
    const counts: Record<string, number> = { All: initialScripts.length };
    for (const s of initialScripts) {
      counts[s.script_type] = (counts[s.script_type] ?? 0) + 1;
    }
    return counts;
  }, [initialScripts]);

  // Apply tab filter + search filter
  const filteredScripts = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();

    return initialScripts.filter((script) => {
      const matchesTab = activeTab === 'All' || script.script_type === activeTab;

      const matchesSearch =
        !term ||
        script.title.toLowerCase().includes(term) ||
        script.script_type.toLowerCase().includes(term) ||
        (script.purpose ?? '').toLowerCase().includes(term) ||
        (script.note ?? '').toLowerCase().includes(term) ||
        script.tags.some((tag) => tag.toLowerCase().includes(term));

      return matchesTab && matchesSearch;
    });
  }, [searchTerm, activeTab, initialScripts]);

  return (
    <div>
      {/* Search bar */}
      <div className="mb-4">
        <SearchBar onSearch={handleSearch} />
      </div>

      {/* Type tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 mb-4 overflow-x-auto">
        {tabs.map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`
                flex items-center gap-1.5 px-3 py-2 text-sm font-medium whitespace-nowrap
                border-b-2 transition-colors duration-150
                ${isActive
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
                }
              `}
            >
              {tab}
              <span className={`text-xs px-2 py-0.5 rounded-full font-normal
                ${isActive ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}
              `}>
                {countByType[tab] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Result list */}
      {filteredScripts.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          {initialScripts.length === 0 ? (
            <>
              <p className="font-medium text-slate-700">No scripts yet</p>
              <p className="text-sm mt-1">Click &quot;+ Add Script&quot; to save your first script.</p>
            </>
          ) : (
            <p className="font-medium text-slate-700">No results found</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {filteredScripts.map((script) => (
            <ScriptCard key={script.id} script={script} />
          ))}
        </div>
      )}

      {/* Result count */}
      <p className="text-xs text-slate-400 mt-4 text-center">
        {filteredScripts.length} script{filteredScripts.length !== 1 ? 's' : ''}
        {activeTab !== 'All' && ` in ${activeTab}`}
        {searchTerm && ` matching "${searchTerm}"`}
      </p>
    </div>
  );
}

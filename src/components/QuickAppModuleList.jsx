import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { filterQuickModules, matchesModulePath } from '@/lib/navigationPreferences';

const TILE_COLOURS = ['#0072FF', '#A855F7', '#FF2E9A'];

export default function QuickAppModuleList({ modules, pathname, tileStyle = false }) {
  const [query, setQuery] = useState('');
  const visible = filterQuickModules(modules, query);
  return (
    <div className="min-w-0 border-t border-white/10 pt-2 md:order-3 lg:order-none">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3 text-white">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
          <input type="search" aria-label="Filter quick apps" placeholder="Filter quick apps" value={query} onChange={(event) => setQuery(event.target.value)} className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-white/80" />
        </label>
        {query && <button type="button" aria-label="Clear quick app filter" onClick={() => setQuery('')} className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 text-white"><X className="h-4 w-4" /></button>}
        <span role="status" className="text-xs font-medium text-white">{visible.length} of {modules.length}</span>
      </div>
      <nav aria-label="Quick app modules" className={`overflow-y-auto overscroll-contain rounded-lg p-1 ${tileStyle ? 'max-h-[26rem]' : 'max-h-32'}`}>
        <div className={`grid gap-1.5 ${tileStyle ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6'}`}>
          {visible.map((module, index) => {
            const Icon = module.icon;
            const active = matchesModulePath(pathname, module.path);
            if (tileStyle) {
              const colour = TILE_COLOURS[index % TILE_COLOURS.length];
              return (
                <Link
                  key={module.key}
                  to={module.path}
                  title={module.label}
                  aria-current={active ? 'page' : undefined}
                  className={`group block w-full rounded-md border border-header-foreground/20 bg-workspace-navy/80 p-[1px] text-left backdrop-blur-md transition-all duration-150 focus-visible:ring-2 focus-visible:ring-white ${active ? 'ring-1 ring-[#00C6FF]' : ''}`}
                >
                  <div className="flex min-h-11 items-center justify-between gap-2 rounded-[5px] bg-transparent px-2 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] bg-[#0A2B6D]/90" style={{ border: `1px solid ${colour}` }}>
                        {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" style={{ color: colour }} />}
                      </span>
                      <span className="min-w-0 break-words text-[10.5px] font-extrabold leading-[1.2] text-header-foreground">{module.label}</span>
                    </div>
                    <span aria-hidden="true" className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] bg-[#0A2B6D]/90" style={{ border: `1px solid ${colour}` }}>
                      <span className="h-1 w-1 rounded-[1px]" style={{ backgroundColor: colour }} />
                    </span>
                  </div>
                </Link>
              );
            }
            return (
              <Link key={module.key} to={module.path} title={module.label} aria-current={active ? 'page' : undefined} className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold leading-[1.2] text-white transition-colors focus-visible:ring-2 focus-visible:ring-white ${active ? 'border-sky-300 bg-white/20' : 'border-white/20 bg-white/5 hover:bg-white/15'}`}>
                {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" />}
                <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{module.label}</span>
              </Link>
            );
          })}
        </div>
        {!visible.length && <p className="px-2 py-3 text-sm text-white">No matching quick apps.</p>}
      </nav>
    </div>
  );
}
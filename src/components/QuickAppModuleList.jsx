import React from 'react';
import { Link } from 'react-router-dom';
import { matchesModulePath } from '@/lib/navigationPreferences';

const TILE_COLOURS = ['#0072FF', '#A855F7', '#FF2E9A'];

export default function QuickAppModuleList({ modules, pathname, tileStyle = false }) {
  return (
    <div className="min-w-0 border-t border-[#0A2B6D]/15 pt-1.5 md:order-3 lg:order-none">
      <nav aria-label="Quick app modules" className={`overflow-y-auto overscroll-contain rounded-lg p-1 ${tileStyle ? 'max-h-[26rem]' : 'max-h-32'}`}>
        <div className={`grid gap-1.5 ${tileStyle ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6'}`}>
          {modules.map((module, index) => {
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
                  className={`group block w-full rounded-md border border-[#0A2B6D]/20 bg-white p-[1px] text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#0072FF] ${active ? 'ring-1 ring-[#0072FF]' : ''}`}
                >
                  <div className="flex min-h-11 items-center justify-between gap-2 rounded-[5px] bg-transparent px-2 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] bg-[#0A2B6D]/90" style={{ border: `1px solid ${colour}` }}>
                        {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" style={{ color: colour }} />}
                      </span>
                      <span className="min-w-0 break-words text-[10.5px] font-extrabold leading-[1.2] text-[#0A2B6D]">{module.label}</span>
                    </div>
                    <span aria-hidden="true" className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] bg-[#0A2B6D]/90" style={{ border: `1px solid ${colour}` }}>
                      <span className="h-1 w-1 rounded-[1px]" style={{ backgroundColor: colour }} />
                    </span>
                  </div>
                </Link>
              );
            }
            return (
              <Link key={module.key} to={module.path} title={module.label} aria-current={active ? 'page' : undefined} className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold leading-[1.2] transition-colors focus-visible:ring-2 focus-visible:ring-[#0072FF] ${active ? 'border-[#0072FF] bg-[#EAF3FF] text-[#0A2B6D]' : 'border-[#0A2B6D]/20 bg-[#F8FAFC] text-[#0A2B6D] hover:bg-[#EAF3FF]'}`}>
                {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#0072FF]" />}
                <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{module.label}</span>
              </Link>
            );
          })}
        </div>
        {!modules.length && <p className="px-2 py-3 text-sm text-[#0A2B6D]">No quick apps available.</p>}
      </nav>
    </div>
  );
}
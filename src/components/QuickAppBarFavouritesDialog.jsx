import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { useRole } from '@/lib/useRole';
import { navigationScope, readNavigation, cleanModuleKeys } from '@/lib/navigationPreferences';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export default function QuickAppBarFavouritesDialog({ open, onOpenChange }) {
  const { user, can } = useRole();
  const allowed = useMemo(() => MODULE_DIRECTORY.filter((item) => can(item.key)), [user?.id]);
  const allowedKeys = allowed.map((item) => item.key).join('|');
  const keys = useMemo(() => allowedKeys.split('|').filter(Boolean), [allowedKeys]);
  const scope = navigationScope(user);
  const [favourites, setFavourites] = useState([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!scope) {
      setFavourites([]);
      return;
    }
    try {
      setFavourites(readNavigation(window.localStorage, scope, keys).favourites);
    } catch {
      setFavourites([]);
    }
  }, [scope, keys, open]);

  const save = (next) => {
    setFavourites(next);
    if (!scope) return;
    try {
      const existing = readNavigation(window.localStorage, scope, keys);
      window.localStorage.setItem(scope, JSON.stringify({ favourites: next, recent: existing.recent }));
    } catch {
      /* storage unavailable: keep the in-session list only */
    }
  };

  const toggle = (key) => {
    save(favourites.includes(key) ? favourites.filter((entry) => entry !== key) : cleanModuleKeys([...favourites, key], keys));
  };

  const savedModules = favourites.map((key) => allowed.find((item) => item.key === key)).filter(Boolean);
  const results = allowed.filter((item) => (item.label + ' ' + (item.blurb || '') + ' ' + (item.group || '')).toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogTitle>My favourites</DialogTitle>
        <DialogDescription>Save up to 12 workspaces for one-tap access. Favourites are personal and never change your access permissions.</DialogDescription>
        <div className="flex flex-wrap gap-1.5">
          {savedModules.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1 rounded-full border border-[#0072FF]/30 bg-[#F0F7FF] px-2 py-1 text-xs font-bold text-[#0A2B6D]">
              <Link to={item.path} onClick={() => onOpenChange(false)} className="hover:underline">{item.label}</Link>
              <button type="button" onClick={() => toggle(item.key)} aria-label={'Remove favourite: ' + item.label} className="text-[#5A00D6]"><Star size={12} fill="currentColor" /></button>
            </span>
          ))}
          {!savedModules.length && <p className="text-sm text-[#0A2B6D]">No favourites saved yet. Tap a star below to add one.</p>}
        </div>
        <label className="text-sm font-semibold text-[#0A2B6D]">
          Find a workspace
          <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search modules" className="mt-1 min-h-11 w-full rounded-lg border border-[#0072FF]/30 px-3 text-sm" />
        </label>
        <div className="grid max-h-[45vh] gap-2 overflow-y-auto sm:grid-cols-2">
          {results.map((item) => (
            <div key={item.key} className="flex items-start gap-2 rounded-xl border border-[#0072FF]/20 p-2">
              <Link to={item.path} onClick={() => onOpenChange(false)} className="min-w-0 flex-1 rounded-lg p-1 text-sm">
                <span className="block font-bold text-[#0A2B6D]">{item.label}</span>
                <span className="block text-xs text-[#0A2B6D]/75">{item.group}</span>
              </Link>
              <button
                type="button"
                onClick={() => toggle(item.key)}
                disabled={!scope || (!favourites.includes(item.key) && favourites.length >= 12)}
                aria-pressed={favourites.includes(item.key)}
                aria-label={(favourites.includes(item.key) ? 'Remove favourite: ' : 'Add favourite: ') + item.label}
                className="min-h-9 min-w-9 rounded-lg p-2 text-[#5A00D6] disabled:opacity-40"
              >
                <Star size={16} fill={favourites.includes(item.key) ? 'currentColor' : 'none'} />
              </button>
            </div>
          ))}
          {!results.length && <p className="text-sm text-[#0A2B6D]">No matching workspaces.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, LayoutDashboard, CircleHelp, Bell, UserRound, LayoutGrid, Zap, Settings } from 'lucide-react';
import { useRole } from '@/lib/useRole';
import QuickAppBarFavouritesDialog from '@/components/QuickAppBarFavouritesDialog';

const TILE_GRADIENTS = [
  'linear-gradient(135deg, #FFB300 0%, #FF2E9A 100%)',
  'linear-gradient(135deg, #0072FF 0%, #00C6FF 100%)',
  'linear-gradient(135deg, #A855F7 0%, #5A00D6 100%)',
  'linear-gradient(135deg, #FF2E9A 0%, #D9006C 100%)',
  'linear-gradient(135deg, #00C6FF 0%, #0072FF 100%)',
  'linear-gradient(135deg, #5A00D6 0%, #A855F7 100%)',
  'linear-gradient(135deg, #0072FF 0%, #5A00D6 100%)',
  'linear-gradient(135deg, #0A2B6D 0%, #0072FF 100%)',
];

const tileClass = 'inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-full border-2 border-white/70 px-2.5 text-[10.5px] font-extrabold text-white shadow-[0_2px_8px_rgba(6,26,68,0.35)] transition hover:border-white hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[#0072FF]';

function TileIcon({ Icon }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-white">
      <Icon className="h-3 w-3 shrink-0" style={{ color: '#0072FF' }} />
    </span>
  );
}

export default function QuickAppBarActions() {
  const { can } = useRole();
  const [favouritesOpen, setFavouritesOpen] = useState(false);

  const actions = [
    { id: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { id: 'help', label: 'Help Centre', path: '/help', icon: CircleHelp, allowed: can('help') },
    { id: 'notifications', label: 'Alerts', path: '/notifications', icon: Bell },
    { id: 'profile', label: 'My Profile', path: '/my-profile', icon: UserRound, allowed: can('my-profile') },
    { id: 'frontline', label: 'Frontline Rapid Hub', path: '/frontline-hub', icon: Zap, allowed: can('frontline-hub') },
    { id: 'account', label: 'My Account', path: '/my-profile?tab=details', icon: Settings, allowed: can('my-profile') },
  ].filter((action) => action.allowed !== false);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 border-b border-[#0A2B6D]/15 pb-1.5">
      <button
        type="button"
        onClick={() => setFavouritesOpen(true)}
        className={tileClass}
        style={{ background: TILE_GRADIENTS[0] }}
      >
        <TileIcon Icon={Star} />
        Favourites
      </button>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('chr-open-module-directory'))}
        className={tileClass}
        style={{ background: TILE_GRADIENTS[7] }}
      >
        <TileIcon Icon={LayoutGrid} />
        Open my workspace
      </button>
      {actions.map((action, index) => (
        <Link key={action.id} to={action.path} className={tileClass} style={{ background: TILE_GRADIENTS[(index + 1) % TILE_GRADIENTS.length] }}>
          <TileIcon Icon={action.icon} />
          {action.label}
        </Link>
      ))}
      <QuickAppBarFavouritesDialog open={favouritesOpen} onOpenChange={setFavouritesOpen} />
    </div>
  );
}
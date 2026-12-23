import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, ChevronDown, ListTodo, Menu, MessageCircle, Search, SlidersHorizontal, Smartphone } from 'lucide-react';
import { DEFAULT_BRAND_LOGO } from '@/components/common/BrandLogoLockup';
import BrandSlogan from '@/components/common/BrandSlogan';
import { useRole } from '@/lib/useRole';
import { useUnreadNotificationCount } from '@/lib/usePersonalReminders';

const LINKS = [
  { key: 'frontline-hub', to: '/frontline-hub', label: 'My Day', Icon: Smartphone },
  { key: 'tasks', to: '/tasks', label: 'Tasks', Icon: ListTodo },
  { key: 'communications', to: '/communications', label: 'Messages', Icon: MessageCircle },
];

/** One line on every page: logo, search, the four everyday places, and a button for all other controls. */
export default function SlimHeaderBar({ controlsOpen, onToggleControls, onOpenMenu, menuOpen }) {
  const { pathname } = useLocation();
  const { can } = useRole();
  const { data: unread = 0 } = useUnreadNotificationCount();
  const item = 'slim-header-item';
  return (
    <div className="slim-header workspace-header-width">
      {onOpenMenu && <button type="button" className={`${item} lg:!hidden`} aria-label="Menu" aria-expanded={Boolean(menuOpen)} onClick={onOpenMenu}><Menu aria-hidden="true" /></button>}
      <Link to="/dashboard" className="slim-header-brand" aria-label="ComplianceHR Infinity, go to dashboard">
        <img src={DEFAULT_BRAND_LOGO} alt="" className="slim-header-logo" />
        <span className="min-w-0">
          <span className="slim-header-name">Compliance<b>HR Infinity</b></span>
          <BrandSlogan size="xs" compact lightBackground className="slim-header-slogan !mt-0" />
        </span>
      </Link>
      <button type="button" className={`${item} slim-header-search`} onClick={() => window.dispatchEvent(new Event('chr-open-module-directory'))}><Search aria-hidden="true" /><span>Find anything</span></button>
      <nav aria-label="Everyday places" className="slim-header-links">
        {LINKS.filter((link) => can(link.key)).map(({ key, to, label, Icon }) => <Link key={key} to={to} className={`${item} slim-header-wide`} aria-current={pathname === to ? 'page' : undefined}><Icon aria-hidden="true" /><span>{label}</span></Link>)}
        {can('notifications') && <Link to="/notifications" className={item} aria-current={pathname === '/notifications' ? 'page' : undefined} aria-label={unread ? `Alerts, ${unread} unread` : 'Alerts'}><Bell aria-hidden="true" /><span>Alerts</span>{unread > 0 && <b className="slim-header-count">{unread}</b>}</Link>}
        <button type="button" className={`${item} slim-header-more`} aria-expanded={controlsOpen} aria-controls="workspace-controls" aria-label="All controls" onClick={onToggleControls}><SlidersHorizontal aria-hidden="true" /><span>All controls</span><ChevronDown aria-hidden="true" className={controlsOpen ? 'rotate-180' : ''} /></button>
      </nav>
    </div>
  );
}

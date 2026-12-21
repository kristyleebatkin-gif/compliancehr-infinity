import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import CopilotDock from '@/components/v8000/CopilotDock';
import { usePersonalReminders,useUnreadNotificationCount } from '@/lib/usePersonalReminders';
import EnterpriseFloatingWorkspaceDock from '@/components/EnterpriseFloatingWorkspaceDock';
import { LayoutGrid, Star, Bell, CircleHelp, LayoutDashboard, UserRound, Settings, Zap, LogOut, Moon, Sun, History, SlidersHorizontal, GitBranch, Inbox, Megaphone, MessageSquare, MapPin, ShieldCheck, UsersRound } from 'lucide-react';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { useRole } from '@/lib/useRole';
import { navigationScope, readNavigation, cleanModuleKeys, matchesModulePath } from '@/lib/navigationPreferences';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const buttonClass = "inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-full border border-[#B7D6FF] bg-white px-3 py-1.5 text-xs font-bold text-[#123D80] shadow-sm transition hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500";
const primaryClass = buttonClass + " !border-[#185BB5] !bg-[#1754A6] !text-white hover:!bg-[#123D80]";
const groupClass = "flex flex-wrap items-center gap-1.5";


export default function WorkspaceNavigationTools({ controlsRef, unread, darkMode, onToggleTheme }) {
  const location = useLocation();
  const { user, can, navRole } = useRole();
  const allowed = MODULE_DIRECTORY.filter((item) => can(item.key));
  const allowedKeyString = allowed.map((item) => item.key).join('|');
  const keys = useMemo(() => allowedKeyString.split('|').filter(Boolean), [allowedKeyString]);
  const scope = navigationScope(user);
  const [preferences, setPreferences] = useState({ scope: null, favourites: [], recent: [] });
  const [open, setOpen] = useState(false);
  const [favouritesOpen, setFavouritesOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const reminderQuery = usePersonalReminders();
  const unreadQuery=useUnreadNotificationCount();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const active = allowed.find((item) => matchesModulePath(location.pathname, item.path))
    || (['/roster', '/shifts'].some((path) => matchesModulePath(location.pathname, path)) ? allowed.find((item) => item.key === 'rostering') : null);

  useEffect(() => {
    let saved;
    try { saved = readNavigation(window.localStorage, scope, keys); } catch { saved = { favourites: [], recent: [] }; }
    setPreferences({ scope, ...saved });
  }, [scope, keys]);

  useEffect(() => {
    if (!scope || !active) return;
    setPreferences((previous) => {
      const saved = previous.scope === scope ? previous : { scope, favourites: [], recent: [] };
      if (saved.recent[0] === active.key) return previous;
      return { ...saved, recent: cleanModuleKeys([active.key, ...saved.recent], keys, 5) };
    });
  }, [scope, active?.key, keys]);

  useEffect(() => {
    if (!scope || preferences.scope !== scope) return;
    try {
      window.localStorage.setItem(scope, JSON.stringify({ favourites: cleanModuleKeys(preferences.favourites, keys), recent: cleanModuleKeys(preferences.recent, keys, 5) }));
      setStorageUnavailable(false);
    } catch { setStorageUnavailable(true); }
  }, [preferences, scope, keys]);

  useEffect(() => {
    const show = () => { setQuery(''); setGroup(''); setOpen(true); };
    window.addEventListener('chr-open-module-directory', show);
    return () => window.removeEventListener('chr-open-module-directory', show);
  }, []);
  useEffect(() => { setOpen(false); setFavouritesOpen(false); setRecentOpen(false); }, [location.pathname, location.search, scope, navRole]);
  const favourites = preferences.scope === scope ? cleanModuleKeys(preferences.favourites, keys) : [];
  const recent = preferences.scope === scope ? cleanModuleKeys(preferences.recent, keys, 5) : [];
  const results = allowed.filter((item) => (!group || item.group === group) && (item.label + ' ' + item.blurb + ' ' + item.group).toLowerCase().includes(query.trim().toLowerCase()));
  const toggleFavourite = (key) => {
    if (!scope) return;
    setPreferences((previous) => {
      const current = previous.scope === scope ? previous : { scope, favourites: [], recent: [] };
      return { ...current, favourites: current.favourites.includes(key) ? current.favourites.filter((entry) => entry !== key) : cleanModuleKeys([...current.favourites, key], keys) };
    });
  };

  const actionLinks = [
    {key:'approvals', label:'Approval Inbox',path:'/approvals',Icon:Inbox},
    {key:'approval-engine',label:'Approval Chains',path:'/approval-engine',Icon:GitBranch},
    {key:'communications',label:'Communication',path:'/communications',Icon:Megaphone},
    {key:'feedback',label:'Feedback & Surveys',path:'/feedback',Icon:MessageSquare},
    {key:'community-council',label:'Community Council Hub',path:'/community-council',Icon:MapPin},
    {key:'users',label:'Users & Permissions',path:'/users',Icon:UsersRound},
    {key:'remote-access',label:'Remote Access',path:'/remote-access',Icon:ShieldCheck},
  ].filter(item=>can(item.key));
  const link = (key, path, label, Icon) => can(key) ? <Link key={key+path} to={path} className={buttonClass} aria-current={location.pathname===path?'page':undefined}><Icon size={15} className="shrink-0" aria-hidden="true" />{label}</Link> : null;
  return <section aria-label="Workspace controls and shortcuts" className="mx-auto w-full max-w-[1440px] min-w-0 px-2 pt-2 sm:px-3">
    <div className="rounded-2xl border border-[#9CC8F8] bg-gradient-to-br from-[#EFF7FF] to-white p-3 text-[#123D80] shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#1754A6] text-white"><SlidersHorizontal size={17}/></span>Workspace Controls &amp; Shortcuts</h2>
        <nav aria-label="Breadcrumb" className="min-w-0 break-words text-xs font-semibold">{active? <span aria-current="page">{active.label}</span>:'Workspace'}</nav>
      </div>
      <div className={groupClass}>
        <Dialog open={favouritesOpen} onOpenChange={setFavouritesOpen}>
          <DialogTrigger asChild><button type="button" className={buttonClass}><Star size={16} className="text-amber-600" />Favourites {favourites.length>0 && <span>({favourites.length})</span>}</button></DialogTrigger>
          <DialogContent><DialogTitle>Favourites</DialogTitle><DialogDescription>Open your saved shortcuts or manage them in your workspace directory.</DialogDescription>
            {favourites.length? favourites.map(key=>allowed.find(item=>item.key===key)).filter(Boolean).map(item=><div key={item.key} className="flex items-center gap-2 rounded-lg border p-2"><Link to={item.path} onClick={()=>setFavouritesOpen(false)} className="flex-1 font-semibold">{item.label}</Link><button type="button" onClick={()=>toggleFavourite(item.key)} className={buttonClass} aria-label={'Remove favourite: '+item.label}>Remove</button></div>):<p className="text-sm">No favourites saved yet.</p>}
            <button className={primaryClass} onClick={()=>{setFavouritesOpen(false);setOpen(true);}}>Manage favourites</button>
          </DialogContent>
        </Dialog>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><button type="button" className={primaryClass}><LayoutGrid size={16} />Open my workspace <span>({allowed.length})</span></button></DialogTrigger>
          <DialogContent className="sm:max-w-3xl">
            <DialogTitle>Module directory</DialogTitle>
            <DialogDescription>Search your permitted workspaces and save up to 12 favourites. Personal shortcuts never change access permissions.</DialogDescription>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Search<input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search modules" className="mt-1 min-h-11 w-full rounded-lg border border-[#0072FF]/30 px-3" /></label>
              <label className="text-sm font-semibold">Group<select value={group} onChange={(event) => setGroup(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[#0072FF]/30 px-3"><option value="">All groups</option>{[...new Set(allowed.map(item=>item.group))].map(label=><option key={label} value={label}>{label}</option>)}</select></label>
            </div>
            <p role="status" className="text-sm">{results.length} of {allowed.length} permitted workspaces</p>
            <div className="grid gap-2 sm:grid-cols-2">{results.map((item) => <div key={item.key} className="flex items-start gap-2 rounded-xl border border-[#0072FF]/20 p-3">
              <Link to={item.path} onClick={() => setOpen(false)} className="min-w-0 flex-1 rounded-lg py-2"><span className="block font-bold">{item.label}</span><span className="block text-xs">{item.group}</span><span className="mt-1 block text-sm">{item.blurb}</span></Link>
              <button type="button" onClick={() => toggleFavourite(item.key)} disabled={!scope || (!favourites.includes(item.key) && favourites.length >= 12)} aria-label={(favourites.includes(item.key) ? 'Remove favourite: ' : 'Add favourite: ') + item.label} aria-pressed={favourites.includes(item.key)} className="min-h-11 min-w-11 rounded-lg p-3 text-[#5A00D6] disabled:opacity-40"><Star size={18} fill={favourites.includes(item.key) ? 'currentColor' : 'none'} /></button>
            </div>)}</div>
            {!results.length && <p>No matching workspaces. Try another search or group.</p>}
            {(!scope || storageUnavailable) && <p role="status" className="text-sm">Personal shortcuts cannot be saved on this device right now.</p>}
          </DialogContent>
        </Dialog>
        {link('dashboard','/dashboard','Dashboard',LayoutDashboard)}
        {can('notifications') && <Link to="/notifications" className={buttonClass}><Bell size={16} className="text-[#B91C58] shrink-0" />Notifications &amp; Alerts {unreadQuery.data>0 && <span title="Unread stored notifications" className="rounded-full bg-[#FCE7F3] px-1.5 text-[#9D174D]">{unreadQuery.data}</span>}{reminderQuery.data?.reminders?.length>0 && <span className="rounded-full bg-amber-100 px-1.5 text-amber-900">{reminderQuery.data.reminders.length} due</span>}</Link>}
        {link('help','/help','Help Centre',CircleHelp)}
        {link('my-profile','/my-profile','My Profile',UserRound)}
        {link('my-profile','/my-profile?tab=details','My Account',Settings)}
        {link('frontline-hub','/frontline-hub','Frontline Rapid Hub',Zap)}
        <Dialog open={recentOpen} onOpenChange={setRecentOpen}>
          <DialogTrigger asChild><button type="button" className={buttonClass}><History size={15}/>Recent</button></DialogTrigger>
          <DialogContent><DialogTitle>Recent workspaces</DialogTitle><DialogDescription>Your most recent permitted modules on this device.</DialogDescription>{recent.length?recent.map(key=>allowed.find(item=>item.key===key)).filter(Boolean).map(item=><Link key={item.key} to={item.path} onClick={()=>setRecentOpen(false)} className="rounded-lg border p-3 font-semibold">{item.label}</Link>):<p className="text-sm">No recent workspaces yet.</p>}</DialogContent>
        </Dialog>
        {onToggleTheme && <button type="button" className={buttonClass} onClick={onToggleTheme}>{darkMode?<Sun size={15}/>:<Moon size={15}/>} {darkMode?'Light mode':'Dark mode'}</button>}
        <button type="button" className={buttonClass} onClick={()=>base44.auth.logout()}><LogOut size={15}/>Sign out</button>
      </div>
      {actionLinks.length>0 && <div className="mt-2 border-t border-[#D4E5F9] pt-2"><h3 className="mb-1 text-xs font-bold text-[#345D91]">Communication, approvals &amp; access</h3><div className={groupClass}>{actionLinks.map(({key,path,label,Icon})=>link(key,path,label,Icon))}</div></div>}
      <div className="mt-2 border-t border-[#D4E5F9] pt-2"><h3 className="mb-1 text-xs font-bold text-[#345D91]">Quick actions &amp; views</h3><div className={groupClass}>
        <EnterpriseFloatingWorkspaceDock inline />
        <CopilotDock />
        <div ref={controlsRef} className="min-w-0" />
      </div></div>
    </div>
  </section>;
}

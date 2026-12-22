import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import CopilotDock from '@/components/v8000/CopilotDock';
import { usePersonalReminders,useUnreadNotificationCount } from '@/lib/usePersonalReminders';
import EnterpriseFloatingWorkspaceDock from '@/components/EnterpriseFloatingWorkspaceDock';
import WorkspaceRemote, {remoteTile} from '@/components/WorkspaceRemote';
import { LayoutGrid, Star, Heart, Menu, Monitor, FolderOpen, LockKeyhole, Bell, CircleHelp, LayoutDashboard, UserRound, Settings, Zap, LogOut, Moon, Sun, History, SlidersHorizontal, GitBranch, Inbox, Megaphone, MessageSquare, MapPin, ShieldCheck, UsersRound, Newspaper, ClipboardList, Sparkles } from 'lucide-react';
import { permittedRemoteEntries } from '@/lib/remoteNavigationDirectory';
import { SECOND_SCREEN_VIEWS, secondScreenPath } from '@/lib/secondScreen';
import { useRole } from '@/lib/useRole';
import { navigationScope, readNavigation, cleanModuleKeys, matchesModulePath } from '@/lib/navigationPreferences';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const buttonClass = "inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-full border border-[#B7D6FF] bg-white px-3 py-1.5 text-xs font-bold text-[#123D80] shadow-sm transition hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500";
const primaryClass = buttonClass + " !border-[#185BB5] !bg-[#1754A6] !text-white hover:!bg-[#123D80]";



export default function WorkspaceNavigationTools({ controlsRef, unread, darkMode, onToggleTheme, onOpenMenu, menuOpen, onSecurityPin, onScreensaver, viewOptions }) {
  const location = useLocation();
  const { user, can, navRole } = useRole();
  const allowed = permittedRemoteEntries(can,navRole);
  const allowedKeyString = allowed.map((item) => item.key).join('|');
  const keys = useMemo(() => allowedKeyString.split('|').filter(Boolean), [allowedKeyString]);
  const scope = navigationScope(user);
  const [preferences, setPreferences] = useState({ scope: null, favourites: [], recent: [] });
  const [open, setOpen] = useState(false);
  const [favouritesOpen, setFavouritesOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [personalOpen,setPersonalOpen]=useState(false);
  const [documentOpen,setDocumentOpen]=useState(false);
  const [secondScreenOpen,setSecondScreenOpen]=useState(false);
  const reminderQuery = usePersonalReminders();
  const unreadQuery=useUnreadNotificationCount();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const active = allowed.find(item=>item.path===location.pathname+location.search) || allowed.find((item) => matchesModulePath(location.pathname, item.path))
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
  const extra = kind => allowed.filter(item=>item.kind===kind);
  const customTones = {'user-guides':'aqua','company-safe':'emerald','data-control':'royal','executive-dashboards':'sapphire','my-payroll':'copper'};
  const secondScreenViews=SECOND_SCREEN_VIEWS.filter(item=>can(item.navKey));
  const extraLinks = (kind,close) => extra(kind).map(item=><Link key={item.key} to={item.path} onClick={()=>close(false)} className="flex min-h-11 items-center gap-2 rounded-lg border p-3 font-semibold"><item.icon aria-hidden="true" size={17}/>{item.label}</Link>);
  const toggleFavourite = (key) => {
    if (!scope) return;
    setPreferences((previous) => {
      const current = previous.scope === scope ? previous : { scope, favourites: [], recent: [] };
      return { ...current, favourites: current.favourites.includes(key) ? current.favourites.filter((entry) => entry !== key) : cleanModuleKeys([...current.favourites, key], keys) };
    });
  };

  const actionLinks = [
    {key:'approvals', label:'Approval Inbox',path:'/approvals',Icon:Inbox,tone:'blue'},
    {key:'approval-engine',label:'Approval Chains',path:'/approval-engine',Icon:GitBranch,tone:'royal'},
    {key:'communications',label:'Communication',path:'/communications',Icon:Megaphone,tone:'coral'},
    {key:'feedback',label:'Feedback & Surveys',path:'/feedback',Icon:MessageSquare,tone:'magenta'},
    {key:'community-council',label:'Community Council Hub',path:'/community-council',Icon:MapPin,tone:'copper'},
    {key:'our-participants',label:'Participant Profiles',path:'/our-participants',Icon:Heart,tone:'pink'},
  ].filter(item=>can(item.key));
  const link = (key, path, label, Icon, tone='blue') => can(key) ? <Link key={key+path} to={path} className={remoteTile(tone)} aria-current={location.pathname+location.search===path || (!location.search&&location.pathname===path)?'page':undefined}><Icon size={15} aria-hidden="true" /><span>{label}</span></Link> : null;
  return <>
    <WorkspaceRemote kind="controls" title="Workspace Controls" icon={SlidersHorizontal} details={active ? 'Current: '+active.label : undefined} leading={<button type="button" className="workspace-remote-menu" aria-label="Open workspace menu" aria-expanded={onOpenMenu?menuOpen:open} onClick={onOpenMenu||(()=>{setQuery('');setGroup('');setOpen(true);})}><Menu aria-hidden="true"/></button>}>
      <div className="workspace-remote-grid">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('cyan')}><LayoutGrid size={16} aria-hidden="true" /><span>Open my workspace ({allowed.length})</span></button></DialogTrigger>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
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

        {link('my-profile','/my-profile','My Profile',UserRound,'blue')}
        {link('my-profile','/my-profile?tab=details','My Account',Settings,'indigo')}
        {link('users','/users','Users & Permissions',UsersRound,'violet')}
        {link('remote-access','/remote-access','Remote Access',ShieldCheck,'teal')}
        {link('help','/help','Help Centre',CircleHelp,'plum')}
        {extra('controls').map(item=><Link key={item.key} to={item.path} className={remoteTile(customTones[item.key]||'teal')}><item.icon aria-hidden="true"/><span>{item.label}</span></Link>)}
        {extra('personal').length>0 && <Dialog open={personalOpen} onOpenChange={setPersonalOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('magenta')}><UserRound aria-hidden="true"/><span>Personal options</span></button></DialogTrigger>
          <DialogContent><DialogTitle>Personal options</DialogTitle><DialogDescription>Open your permitted profile sections.</DialogDescription>{extraLinks('personal',setPersonalOpen)}</DialogContent>
        </Dialog>}
        {onSecurityPin && <button type="button" className={remoteTile('gold')} onClick={onSecurityPin}><LockKeyhole aria-hidden="true"/><span>Workspace Security PIN</span></button>}
        {onScreensaver && <button type="button" className={remoteTile('aqua')} onClick={onScreensaver}><Monitor aria-hidden="true"/><span>Screensaver settings</span></button>}
        {onToggleTheme && <button type="button" className={remoteTile('sapphire')} onClick={onToggleTheme}>{darkMode?<Sun size={15} aria-hidden="true"/>:<Moon size={15} aria-hidden="true"/>}<span>{darkMode?'Light mode':'Dark mode'}</span></button>}
        <button type="button" className={remoteTile('coral')} onClick={()=>base44.auth.logout()}><LogOut size={15} aria-hidden="true"/><span>Sign out</span></button>
      </div>
    </WorkspaceRemote>
    <WorkspaceRemote kind="shortcuts" title="Shortcuts, Quick Actions &amp; Views" icon={Zap}>
      <div className="workspace-remote-grid">
        <Dialog open={favouritesOpen} onOpenChange={setFavouritesOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('gold')}><Star size={16} aria-hidden="true" /><span>Favourites {favourites.length>0 && '('+favourites.length+')'}</span></button></DialogTrigger>
          <DialogContent><DialogTitle>Favourites</DialogTitle><DialogDescription>Open your saved shortcuts or manage them in your workspace directory.</DialogDescription>
            {favourites.length? favourites.map(key=>allowed.find(item=>item.key===key)).filter(Boolean).map(item=><div key={item.key} className="flex items-center gap-2 rounded-lg border p-2"><Link to={item.path} onClick={()=>setFavouritesOpen(false)} className="flex-1 font-semibold">{item.label}</Link><button type="button" onClick={()=>toggleFavourite(item.key)} className={buttonClass} aria-label={'Remove favourite: '+item.label}>Remove</button></div>):<p className="text-sm">No favourites saved yet.</p>}
            <button className={primaryClass} onClick={()=>{setFavouritesOpen(false);setOpen(true);}}>Manage favourites</button>
          </DialogContent>
        </Dialog>
        <Dialog open={recentOpen} onOpenChange={setRecentOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('indigo')}><History size={15} aria-hidden="true"/><span>Recent</span></button></DialogTrigger>
          <DialogContent><DialogTitle>Recent workspaces</DialogTitle><DialogDescription>Your most recent permitted modules on this device.</DialogDescription>{recent.length?recent.map(key=>allowed.find(item=>item.key===key)).filter(Boolean).map(item=><Link key={item.key} to={item.path} onClick={()=>setRecentOpen(false)} className="rounded-lg border p-3 font-semibold">{item.label}</Link>):<p className="text-sm">No recent workspaces yet.</p>}</DialogContent>
        </Dialog>

        {link('dashboard','/dashboard','Dashboard',LayoutDashboard,'cyan')}
        {link('today','/today','Administration Workspace',Sun,'sapphire')}
        {link('team-leader','/team-leader','Team Leader Workspace',Sparkles,'plum')}
        {link('daily-briefing','/briefing','Daily Briefing',Newspaper,'aqua')}
        {link('tasks','/tasks','Tasks',ClipboardList,'emerald')}
        {can('notifications') && <Link to="/notifications" aria-current={location.pathname==='/notifications'?'page':undefined} className={remoteTile('rose')}><Bell size={16} aria-hidden="true"/><span className="workspace-remote-notification-label">Notifications &amp; Alerts {unreadQuery.data>0 && <span title="Unread stored notifications" className="workspace-remote-count">{unreadQuery.data}</span>}{reminderQuery.data?.reminders?.length>0 && <span className="workspace-remote-count">{reminderQuery.data.reminders.length} due</span>}</span></Link>}
        {link('frontline-hub','/frontline-hub','Frontline Rapid Hub',Zap,'violet')}
        {actionLinks.map(({key,path,label,Icon,tone})=>link(key,path,label,Icon,tone))}
        {extra('shortcuts').filter(item=>item.key!=='notifications').map(item=><Link key={item.key} to={item.path} className={remoteTile(customTones[item.key]||'indigo')}><item.icon aria-hidden="true"/><span>{item.label}</span></Link>)}
        {extra('document').length>0 && <Dialog open={documentOpen} onOpenChange={setDocumentOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('teal')}><FolderOpen aria-hidden="true"/><span>Document tools</span></button></DialogTrigger>
          <DialogContent><DialogTitle>Document tools</DialogTitle><DialogDescription>Open permitted Document Vault sections.</DialogDescription>{extraLinks('document',setDocumentOpen)}</DialogContent>
        </Dialog>}
        {secondScreenViews.length>0 && <Dialog open={secondScreenOpen} onOpenChange={setSecondScreenOpen}>
          <DialogTrigger asChild><button type="button" className={remoteTile('aqua')}><Monitor aria-hidden="true"/><span>Second screen</span></button></DialogTrigger>
          <DialogContent><DialogTitle>Open a second screen</DialogTitle><DialogDescription>Choose a permitted module to open in a new browser tab.</DialogDescription>{secondScreenViews.map(entry=><a key={entry.key} href={secondScreenPath(entry.key)} target="_blank" rel="noopener noreferrer" onClick={()=>setSecondScreenOpen(false)} className="flex min-h-11 items-center gap-2 rounded-lg border p-3 font-semibold"><Monitor aria-hidden="true" size={17}/>{entry.label}</a>)}</DialogContent>
        </Dialog>}
        <EnterpriseFloatingWorkspaceDock inline />
        <CopilotDock />
        {viewOptions}
        <div ref={controlsRef} className="contents" />
      </div>
    </WorkspaceRemote>
  </>;
}

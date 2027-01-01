import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { approvedClientScope, sameClientScope, checkedScopedRows, exactNotification } from '@/lib/clientScopedEntities';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { useQueryClient } from '@tanstack/react-query';
import { useRole } from '@/lib/useRole';
import { useToast } from '@/components/ui/use-toast';
import PersonalReminderPanel from '@/components/PersonalReminderPanel';
import ModuleShell from '@/components/module/ModuleShell';
import { Button } from '@/components/ui/button';
import { Image } from '@/components/ui/image';
import { Bell, PartyPopper, Check, CheckCheck, ExternalLink, Inbox } from 'lucide-react';
import moment from 'moment';

const TYPE_TONES = {
  'Expiry Alert': 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  'Training Expiry': 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  'Incident Escalation': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  'Overdue Escalation': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  'Review Reminder': 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  'Policy Review': 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  'Task Assigned': 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  'Weekly Compliance Summary': 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  'NDIS Audit Due': 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  'Birthday Shout-out': 'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
  'General': 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const NOTIF_TYPES = [
  'General', 'Expiry Alert', 'Training Expiry', 'Review Reminder', 'Policy Review',
  'Incident Escalation', 'Overdue Escalation', 'Task Assigned',
  'Weekly Compliance Summary', 'NDIS Audit Due', 'Birthday Shout-out',
];

const PAGE_SIZE = 25;

// Click-through routing: explicit action_url first, then the linked entity or module.
const ENTITY_LINKS = {
  Incident: (id) => (id ? `/incidents/${id}` : '/incidents'),
  Policy: () => '/compliance',
  TrainingCompletion: () => '/training',
  EmployeeDocument: () => '/staff',
  ComplianceChecklistEntry: () => '/compliance',
  ImprovementAction: () => '/quality',
  InternalAudit: () => '/compliance',
  Risk: () => '/risks',
  Invoice: () => '/invoicing',
  Quote: () => '/quotes',
  Shift: () => '/rostering',
  TodoTask: () => '/tasks',
  Task: () => '/tasks',
};

const resolveLink = (n) => {
  if (typeof n.action_url==='string' && (/^\/(?!\/)/.test(n.action_url) || /^https:\/\//i.test(n.action_url))) return n.action_url;
  const type = n.linked_entity_type || '';
  if (ENTITY_LINKS[type]) return ENTITY_LINKS[type](n.linked_entity_id);
  const mod = MODULE_DIRECTORY.find((m) => m.label === type);
  return mod ? mod.path : null;
};

export default function Notifications() {
  const { user,can }=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||!can('notifications'))return <div role="alert" className="p-4">Notification Centre unavailable until account access is verified.</div>;
  return <ScopedNotifications key={scope.key} scope={scope}/>;
}

function ScopedNotifications({scope}) {
  const queryClient=useQueryClient(),identity=scope.tenant,actor=scope.actor;
  const requestId=useRef(0),alive=useRef(true),writeLock=useRef(false);
  const [loadError,setLoadError]=useState('');
  const [writing,setWriting]=useState(false);
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [readFilter, setReadFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const current=useCallback(()=>alive.current&&sameClientScope(scope,getClientTenantContext()),[scope.key]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;requestId.current++;};},[]);

  const buildQuery = useCallback(() => {
    const query = { recipient_id:actor, tenant_id:identity };
    if (readFilter === 'unread') query.read = false;
    if (typeFilter !== 'all') query.type = typeFilter;
    return query;
  }, [actor, identity, readFilter, typeFilter]);

  const load = useCallback(async (nextCursor = null) => {
    if(!current())return;
    const request=++requestId.current;
    setLoading(true);setLoadError('');
    if(!nextCursor){setItems([]);setHasMore(false);setCursor(null);}
    try {
      const page=await base44.entities.Notification.filter(buildQuery(),{sort:'-created_date',limit:PAGE_SIZE,...(nextCursor?{cursor:nextCursor}:{})});
      const rows=checkedScopedRows(page,scope,PAGE_SIZE,n=>exactNotification(n,scope)&&(readFilter!=='unread'||n.read===false)&&(typeFilter==='all'||n.type===typeFilter));
      if(page?.has_more&&page.next_cursor===nextCursor)throw new Error('Notification page did not advance.');
      if(!current()||request!==requestId.current)return;
      setItems(prev=>nextCursor?[...new Map([...prev,...rows].map(n=>[n.id,n])).values()]:rows);
      setCursor(page.next_cursor||null);setHasMore(!!page.has_more);
    } catch(error){if(current()&&request===requestId.current)setLoadError('Notification results could not be verified.');}
    finally{if(current()&&request===requestId.current)setLoading(false);}
  },[buildQuery,current,scope.key,readFilter,typeFilter]);
  const latestLoad=useRef(load);latestLoad.current=load;
  const refresh=useCallback(()=>{
    if(!current())return;
    queryClient.invalidateQueries({queryKey:['notification-unread-count',identity,actor]});
    return latestLoad.current(null);
  },[current,queryClient,identity,actor]);
  useEffect(()=>{load(null);return()=>{requestId.current++;};},[load]);
  useEffect(()=>{
    if(!current())return;
    const unsubscribe=base44.entities.Notification.subscribe(()=>refresh());
    const focus=()=>refresh();
    window.addEventListener('focus',focus);
    return ()=>{unsubscribe();window.removeEventListener('focus',focus);};
  },[current,refresh]);

  const markRead = async (notification) => {
    if(writeLock.current||!current()||notification.read||!exactNotification(notification,scope))return;
    writeLock.current=true;setWriting(true);
    try{
      const fresh=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),fresh)?.key!==scope.key)throw new Error('Account scope changed.');
      const before=await base44.entities.Notification.get(notification.id);
      if(!current()||before?.id!==notification.id||!exactNotification(before,scope))throw new Error('Notification identity not confirmed.');
      if(before.read!==true){
        await base44.entities.Notification.update(notification.id,{read:true});
        if(!current())return;
        const receipt=await base44.entities.Notification.get(notification.id);
        if(!current()||receipt?.id!==notification.id||!exactNotification(receipt,scope)||receipt.read!==true)throw new Error('Update not confirmed.');
      }
    }catch{if(current())toast({title:'Notification read status not confirmed',variant:'destructive'});}
    finally{writeLock.current=false;if(current()){setWriting(false);await refresh();}}
  };
  const markAllRead=async()=>{
    if(writeLock.current||!current())return;
    writeLock.current=true;setWriting(true);
    try{
      const fresh=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),fresh)?.key!==scope.key)throw new Error('Account scope changed.');
      const match={tenant_id:identity,recipient_id:actor,read:false};
      await base44.entities.Notification.updateMany(match,{$set:{read:true}});
      if(!current())return;
      const remaining=await base44.entities.Notification.count(match);
      if(!current())return;
      if(remaining!==0)throw new Error('Unread notifications remain or could not be verified.');
      toast({title:'Stored unread count now reports zero'});
    }catch{if(current())toast({title:'Could not confirm all notifications were read',variant:'destructive'});}
    finally{writeLock.current=false;if(current()){setWriting(false);await refresh();}}
  };

  return (
    <div className="space-y-4">
      <ModuleShell
        title="Notification Centre"
        subtitle="Stored notifications, personal reminders and workflow delivery review."
        icon={Bell}
        moduleKey="notifications"
        actions={
          <Button variant="outline" size="sm" onClick={markAllRead} disabled={writing||!identity} className="gap-2 border-border bg-white text-[#0A2B6D]">
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <PersonalReminderPanel />

      {/* Summary + filters */}
      <div className="module-filter-bar flex flex-wrap items-center">
        <button
          onClick={() => setReadFilter('all')}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${readFilter === 'all' ? 'gradient-brand text-white shadow-sm' : 'border border-border bg-card text-foreground/60 hover:bg-brand/5'}`}
        >
          All
        </button>
        <button
          onClick={() => setReadFilter('unread')}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${readFilter === 'unread' ? 'gradient-brand text-white shadow-sm' : 'border border-border bg-card text-foreground/60 hover:bg-brand/5'}`}
        >
          Unread
        </button>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground/70 outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="all">All types</option>
          {NOTIF_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {/* List */}
      <div className="space-y-2">
        {loading && items.length === 0 && (
          <div className="flex justify-center py-10">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
          </div>
        )}

        {loadError && <div role="alert" className="rounded-lg border border-amber-300 p-3 text-sm">{loadError} <Button variant="outline" size="sm" onClick={()=>load(null)}>Retry</Button></div>}
        {!loading && !loadError && items.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl border border-border/60 bg-card py-14 text-center shadow-sm">
            <Inbox className="h-10 w-10 text-brand/40" />
            <div className="mt-3 font-semibold text-foreground">No notifications here</div>
            <div className="mt-1 text-sm text-foreground/50">No stored notifications match the current filters. Check personal reminders above.</div>
          </div>
        )}

        {items.map((n) => {
          if (n.type === 'Birthday Shout-out') {
            return (
              <div key={n.id} className={`rounded-2xl border border-pink-200 p-4 shadow-sm transition-opacity dark:border-pink-500/30 ${n.read ? 'bg-pink-50/40 dark:bg-pink-500/5' : 'bg-pink-50 dark:bg-pink-500/10'}`}>
                <div className="flex items-start gap-3">
                  {n.branding_logo_url ? (
                    <Image src={n.branding_logo_url} alt="" fittingType="fit" className="aspect-[13/7] w-20 shrink-0 rounded-xl bg-white p-0.5 shadow-sm" />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-pink-600 shadow-sm">
                      <PartyPopper className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-pink-900 dark:text-pink-300">{n.branding_company_name || 'Birthday Shout-out'}</span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-pink-500" />}
                    </div>
                    <div className="mt-1 text-sm leading-6 text-pink-800 dark:text-pink-300/80">{n.message}</div>
                    {n.branding_slogan && <div className="mt-1 text-xs font-medium text-pink-700/70 dark:text-pink-300/60">{n.branding_slogan}</div>}
                    <div className="mt-2 text-[11px] font-medium text-pink-600/60 dark:text-pink-300/50">{moment(n.created_date).format('D MMM YYYY, h:mm a')}</div>
                  </div>
                </div>
              </div>
            );
          }
          const tone = TYPE_TONES[n.type] || TYPE_TONES['General'];
          return (
            <div
              key={n.id}
              onClick={() => markRead(n)}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 shadow-sm transition-all hover:shadow-md ${n.read ? 'border-border/60 bg-card' : 'border-brand/25 bg-brand/5'}`}
            >
              <div className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read ? 'bg-border' : 'bg-brand'}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${tone}`}>{n.type}</span>
                  {!n.read && <span className="text-[11px] font-bold text-brand">New</span>}
                  <span className="text-[11px] font-medium text-foreground/40">{moment(n.created_date).format('D MMM YYYY, h:mm a')}</span>
                </div>
                <div className={`mt-1.5 text-sm leading-6 ${n.read ? 'text-foreground/60' : 'font-medium text-foreground'}`}>{n.message}</div>
                {resolveLink(n) && (
                  resolveLink(n).startsWith('http') ? (
                    <a
                      href={resolveLink(n)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => { e.stopPropagation(); markRead(n); }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand/90"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <Link
                      to={resolveLink(n)}
                      onClick={() => markRead(n)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand/90"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </Link>
                  )
                )}
              </div>
              {!n.read && (
                <button
                  disabled={writing}
                  onClick={(e) => { e.stopPropagation(); markRead(n); }}
                  title="Mark as read"
                  className="mt-0.5 rounded-lg p-1.5 text-foreground/30 transition-colors hover:bg-brand/10 hover:text-brand"
                >
                  <Check className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}

        {hasMore && (
          <div className="flex justify-center pt-2">
            <Button variant="outline" size="sm" onClick={() => load(cursor)} disabled={loading}>
              {loading ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
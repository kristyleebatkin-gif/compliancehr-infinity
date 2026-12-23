import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MODULE_TRACKERS, trackerQuery } from '@/lib/moduleTrackers';
import { useModuleTrackerCounts } from '@/lib/useModuleTrackerCounts';
import { useRole } from '@/lib/useRole';
import { useAuth } from '@/lib/AuthContext';
import { trackerActor, scopedNotificationPage, trackerDate } from '@/lib/moduleTrackerEvidence';
import { cn } from '@/lib/utils';
import { AlertTriangle, Bell, BellRing, Clock3, Loader2 } from 'lucide-react';

// Best-guess display field for a tracker record (entities name their title differently).
const TITLE_FIELDS = [
  'title', 'name', 'entry_title', 'full_name', 'applicant_name', 'business_name',
  'subject', 'supplier_name', 'equipment_name', 'staff_name', 'participant_name',
  'po_number', 'invoice_number', 'quote_number', 'label',
];
const recordTitle = (r) => {
  if (!r) return 'Record';
  for (const f of TITLE_FIELDS) {
    const v = r[f];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return String(r.created_date || '').slice(0, 10) || 'Record';
};

// Openable per-module alert & notification bell. Alert groups come live from the
// module's compliance trackers; notifications are unread alerts linked to this module.
export default function ModuleAlertsButton() {
  const { pathname } = useLocation();
  const seg = `/${pathname.split('/')[1] || ''}`;
  const {user,can} = useRole();
  const {isAuthenticated} = useAuth();
  const scope = isAuthenticated ? trackerActor(user) : null;
  const key = JSON.stringify([scope?.tenant,scope?.userId,scope?.role,scope?.organisation,seg]);
  return <ScopedModuleAlerts key={key} seg={seg} user={user} scope={scope} canNotify={Boolean(scope&&can('notifications'))}/>;
}

function ScopedModuleAlerts({seg,user,scope,canNotify}) {
  const items = MODULE_TRACKERS[seg];
  const [open, setOpen] = useState(false);
  const tracker = useModuleTrackerCounts(seg,user);
  const counts = scope && tracker.allowed && !tracker.isError ? tracker.data : null;
  const activeCounts = (counts || []).filter(c => c.value > 0);
  const now = Date.now();
  const day = trackerDate(now);
  const notifications = useQuery({
    queryKey:['module-alert-notifications',scope?.tenant,scope?.userId,scope?.role,scope?.organisation,seg],
    enabled:canNotify,
    queryFn:async()=>{
      const page=await base44.entities.Notification.filter({tenant_id:scope.tenant,recipient_id:scope.userId,read:false},{limit:50,sort:'-created_date'});
      return scopedNotificationPage(page,scope,seg);
    },
    staleTime:30000,gcTime:60000,refetchInterval:45000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,refetchOnReconnect:true,retry:false,
  });
  const unread = canNotify && !notifications.isError ? notifications.data?.items || [] : [];
  const activeLabels = activeCounts.map(c => c.label);
  const details = useQuery({
    queryKey:['module-alert-details',scope?.tenant,scope?.userId,scope?.role,scope?.organisation,seg,day,JSON.stringify(activeLabels)],
    enabled:Boolean(scope && tracker.allowed && open && items && activeLabels.length),
    queryFn:async()=>{
      const active=items.filter(item=>activeLabels.includes(item.label));
      const results=await Promise.allSettled(active.map(item=>Promise.resolve().then(()=>base44.entities[item.entity].filter({...trackerQuery(item,item.dynamic,now),tenant_id:scope.tenant},{limit:5,sort:'-created_date'}))));
      return active.map((item,index)=>{
        const result=results[index];
        const page=result.status==='fulfilled'?result.value:null;
        const rows=Array.isArray(page)?page:page?.items;
        const valid=Array.isArray(rows)&&rows.every(record=>typeof record?.id==='string'&&record.id&&record.tenant_id===scope.tenant)&&new Set(rows.map(row=>row.id)).size===rows.length;
        return {label:item.label,mode:item.dynamic,records:valid?rows.map(recordTitle):[],unavailable:!valid};
      });
    },
    staleTime:15000,gcTime:30000,retry:false,
  });
  const groups=scope && !details.isError ? details.data : null;
  const partial=Boolean(canNotify && !notifications.isError && notifications.data?.partial);
  const unavailable=!scope || Boolean(items&&(!tracker.allowed||tracker.isError||counts?.some(c=>c.value===null))) || Boolean(canNotify&&notifications.isError);
  const pending=Boolean(scope&&((items&&tracker.allowed&&(tracker.isPending||tracker.isFetching))||(canNotify&&(notifications.isPending||notifications.isFetching))||(open&&tracker.allowed&&activeLabels.length&&details.isPending)));
  const stale=Boolean((items&&tracker.allowed&&(tracker.isStale||tracker.fetchStatus==='paused'))||(canNotify&&(notifications.isStale||notifications.fetchStatus==='paused')));
  const total=activeCounts.reduce((sum,c)=>sum+c.value,0)+unread.length;
  const incomplete=unavailable||partial||pending||stale||!items||!canNotify;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="relative h-7 w-7 shrink-0 gap-1 rounded-lg border-border/60 bg-card/75 p-1 text-[11px] font-semibold shadow-sm hover:bg-muted [&_svg]:size-3.5" aria-label={`${seg.slice(1) || 'module'} alerts; ${incomplete ? 'not fully verified' : 'checked sources'}`}>
          {total > 0 ? <BellRing className="h-4 w-4 text-danger" /> : incomplete ? <AlertTriangle className="h-4 w-4 text-warning" /> : <Bell className="h-4 w-4" />}
          {total > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white shadow">
              {total > 99 ? '99+' : incomplete ? total + '+' : total}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <div className="border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Bell className="h-4 w-4" /> Alerts &amp; Notifications
          </div>
          <div className="mt-0.5 text-xs text-foreground/55">Tracked attention findings and recent unread notifications</div>
        </div>

        <div className="max-h-80 overflow-y-auto px-4 py-3">
          {stale && <p role="status" className="mb-2 text-xs">Source checks are not current. Previous results, if shown, are not a current all-clear.</p>}
          {pending && <p role="status" className="flex items-center gap-2 py-2 text-sm"><Loader2 className="h-4 w-4 animate-spin"/>Checking sources…</p>}
          {unavailable && <p role="alert" className="mb-2 rounded-lg border border-amber-400 p-2 text-xs font-semibold">Some alert sources are unavailable; absence of an alert is not an all-clear.</p>}
          {!items && <p className="mb-2 text-xs">No module-specific tracker configured.</p>}
          {!canNotify && <p className="mb-2 text-xs">Notification access not verified.</p>}
          {partial && <p className="mb-2 text-xs">Showing matching notifications from the latest 50 accessible unread entries, not a complete count.</p>}
          {!pending && !incomplete && total===0 && <p role="status" className="py-2 text-sm">No attention findings in the checked sources. Other obligations are not assessed here.</p>}
          {total > 0 && (
            <div className="space-y-4">
              {activeCounts.map(c=><p key={c.label} className="text-xs font-semibold">{c.value} {c.label} (tracked findings)</p>)}
              {activeLabels.length>0 && details.isError && <p role="alert" className="text-xs">Matching record details unavailable.</p>}
              {groups?.map((g) => (
                <div key={g.label}>
                  <div className={cn('mb-1.5 flex items-center gap-1.5 text-xs font-bold', g.mode === 'soon' ? 'text-warning' : 'text-danger')}>
                    {g.mode === 'soon' ? <Clock3 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                    {g.label}
                  </div>
                  {g.unavailable ? <p role="alert" className="text-xs">Record details unavailable.</p> : <p className="text-xs text-muted-foreground">{g.records.length ? 'Up to 5 recent matches. Counts may change between checks.' : 'No matching details returned at this check; counts may have changed.'}</p>}
                  <ul className="space-y-1">
                    {g.records.map((name, i) => (
                      <li key={i} className="rounded-lg border border-border/50 bg-muted/40 px-2.5 py-1.5 text-xs text-foreground/80">
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              {unread.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-primary">
                    <Bell className="h-3.5 w-3.5" /> Recent matching notifications ({Math.min(unread.length,8)} shown of {unread.length} found)
                  </div>
                  <ul className="space-y-1">
                    {unread.slice(0, 8).map((n) => (
                      <li key={n.id} className="rounded-lg border border-border/50 bg-muted/40 px-2.5 py-1.5 text-xs">
                        <div className="font-semibold text-foreground/80">{n.type}</div>
                        <div className="text-foreground/65">{n.message}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
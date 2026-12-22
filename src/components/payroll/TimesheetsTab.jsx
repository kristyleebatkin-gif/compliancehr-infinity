import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Clock, AlertTriangle } from 'lucide-react';
import { downloadCsv } from '@/lib/csvExport';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { startOfWeek } from '@/components/payroll/payrollShared';
import { groupTimesheetEvidence, timesheetWeekEnd } from '@/lib/timesheetEvidence';

const hours = v => v === null ? 'Not available' : v.toFixed(2)+'h';
const columns = [
  {label:'Employee profile ID',key:'staffProfileId'},{label:'Roster employee label',key:'name'},
  {label:'Shift ID',key:'shiftId'},{label:'Shift date',key:'date'},{label:'Status',key:'status'},
  {label:'Roster approval status',key:'approval'},{label:'Scheduled start',key:'start'},{label:'Scheduled end',key:'end'},
  {label:'Recorded clock in',key:'clockIn'},{label:'Recorded clock out',key:'clockOut'},
  {label:'Scheduled gross hours (not payable)',key:'planned'},{label:'Recorded elapsed hours (not payable)',key:'observed'},
  {label:'Evidence for review',key:'issues'}
];

export default function TimesheetsTab() {
  const [weekStart,setWeekStart]=useState(()=>startOfWeek());
  const weekEnd=timesheetWeekEnd(weekStart);
  const {user}=useRole();
  const tenant=user?.tenant_id || user?.data?.tenant_id;
  const ready=Boolean(user?.id && tenant && weekEnd);
  const query=useQuery({
    queryKey:['timesheet-evidence',user?.id,tenant,weekStart,weekEnd],
    enabled:ready,
    queryFn:async()=>{
      const result=await readDashboardCollection(options=>base44.entities.Shift.filter(
        {tenant_id:tenant,date:{$gte:weekStart,$lte:weekEnd}},
        {...options,sort:'date',fields:['id','tenant_id','staff_profile_id','employee_name','date','start_time','end_time','clock_in','clock_out','status','approval_status']}
      ));
      if(result.error || result.items.some(s=>s.tenant_id!==tenant)) throw new Error('Complete tenant-scoped evidence unavailable.');
      return result.items;
    },placeholderData:undefined
  });
  const groups=useMemo(()=>groupTimesheetEvidence(ready && query.isSuccess && !query.isFetching ? query.data : []),[ready,query.isSuccess,query.isFetching,query.data]);
  const canExport=ready && query.isSuccess && !query.isFetching && groups.length>0;
  const exceptions=groups.flatMap(g=>g.rows).filter(r=>r.issues).length;
  return <div className="space-y-3">
    <Card className="border-warning/30"><CardContent className="flex gap-3 p-4">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning"/>
      <div><p className="font-semibold">Timesheet evidence — not approved payroll</p>
      <p className="text-sm text-muted-foreground">Scheduled hours and recorded clock duration are different. Clock records do not establish paid hours, breaks, worker attestation or SCHADS entitlements. Reconcile discrepancies using the authorised payroll process. This view does not calculate pay.</p></div>
    </CardContent></Card>
    <div className="flex flex-wrap items-end gap-2">
      <div className="grid gap-1.5"><Label htmlFor="timesheet-week">Week starting (Monday)</Label><Input id="timesheet-week" type="date" value={weekStart} onChange={e=>setWeekStart(e.target.value)}/></div>
      <Button variant="outline" disabled={!canExport} onClick={()=>canExport && downloadCsv(`timesheet-evidence-${weekStart}.csv`,columns,groups.flatMap(g=>g.rows))}>Export evidence CSV</Button>
    </div>
    {!weekEnd ? <p role="alert" className="text-sm text-danger">Select a valid Monday.</p> :
     !ready ? <p role="alert" className="text-sm text-danger">A verified business workspace is required.</p> :
     query.isPending || query.isFetching ? <Card><CardContent className="p-6 text-sm">Loading timesheet evidence…</CardContent></Card> :
     query.isError ? <Card><CardContent className="p-4 text-sm" role="alert">Unable to verify the complete timesheet register. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></CardContent></Card> :
     !groups.length ? <Card><CardContent className="p-6 text-sm text-muted-foreground">No shifts starting in the selected week.</CardContent></Card> :
     <><p className="text-sm text-muted-foreground">{exceptions} shift records with review findings · shifts starting {weekStart}–{weekEnd}; overnight records are not apportioned to payroll periods.</p>
     {groups.map(group=><Card key={group.key}><CardContent className="p-4">
       <div className="flex items-center gap-2"><div className="rounded-lg bg-teal/10 p-2"><Clock className="h-4 w-4 text-teal"/></div>
       <div><p className="font-semibold">{group.name}</p><p className="text-xs text-muted-foreground">{group.rows.length} shift records · {group.linked?'Linked profile ID (not independently verified)':'Identity needs reconciliation'}</p></div></div>
       <div className="mt-2 space-y-2">{group.rows.map(r=><details key={r.shiftId} className="rounded-md border p-2 text-sm">
         <summary className="cursor-pointer font-medium">{r.date} · {r.start || '?'}–{r.end || '?'} · {r.status}</summary>
         <p className="mt-1 text-xs text-muted-foreground">Scheduled: {hours(r.planned)} · Recorded elapsed: {hours(r.observed)} · Roster approval: {r.approval}</p>
         {r.issues && <p className="mt-1 text-xs text-warning">{r.issues}</p>}
         <p className="mt-1 break-all text-xs text-muted-foreground">Clock in: {r.clockIn || 'Not recorded'} · Clock out: {r.clockOut || 'Not recorded'}</p>
       </details>)}</div>
     </CardContent></Card>)}</>}
  </div>;
}

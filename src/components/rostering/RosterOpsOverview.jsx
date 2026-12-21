import { verifiedVehiclePass,latestVehicleCheck } from '../../../base44/shared/vehicleSafety.ts';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { readServiceEvidence } from '@/lib/serviceEvidenceClient';
import ServiceEvidenceLinker from '@/components/rostering/ServiceEvidenceLinker';
import React, { useState, useEffect, useCallback } from 'react';
import { useRole } from '@/lib/useRole';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, AlertTriangle, Car, StickyNote, Clock, ClipboardCheck, Loader2 } from 'lucide-react';
import { format, addDays } from 'date-fns';

// Operations overview for rostering: shift notes done/not done, car safety
// checks done/not done, and clock-in/out approvals — with bulk approval.
export default function RosterOpsOverview({ onOpenApprovals }) {
  const {user}=useRole();
  const canReviewVehicleChecks=['admin','Provider Administrator','Compliance Manager','Administration'].includes(user?.role);
  const [range, setRange] = useState({ from: format(addDays(new Date(), -30), 'yyyy-MM-dd'), to: format(new Date(), 'yyyy-MM-dd') });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError('');
      const [shiftPage, checks] = await Promise.all([
        readDashboardCollection(options => base44.entities.Shift.filter({ status: 'Completed', date: { $gte: range.from, $lte: range.to } }, { ...options, sort: 'id' })),
        canReviewVehicleChecks ? readDashboardCollection(options => base44.entities.VehicleSafetyCheck.filter({ check_date: { $gte: format(addDays(new Date(range.from+'T00:00:00'),-1),'yyyy-MM-dd'), $lte: format(addDays(new Date(range.to+'T00:00:00'),1),'yyyy-MM-dd') } }, { ...options, sort: 'id' })) : Promise.resolve({items:[], error:null}),
      ]);
      if (shiftPage.error || checks.error) throw new Error(shiftPage.error || checks.error);
      const shifts = shiftPage.items;
      const evidence = await readServiceEvidence(shifts);
      if (evidence.error) throw new Error(evidence.error);
      const linkedShiftIds = new Set(evidence.items.filter(row => row.state === 'linked').map(row => row.shift_id));
      const missingNotes = shifts.filter(shift => !linkedShiftIds.has(shift.id));
      const travelShifts = shifts; // Review all completed shifts; transport requirement is not inferred from a missing check.
      const missingChecks = travelShifts.filter(s=>!verifiedVehiclePass(s,checks.items));
      const unsuccessful = missingChecks.filter(s=>latestVehicleCheck(s,checks.items)?.inspection_result==='Unsuccessful');
      setData({
        shifts,
        notesDone: shifts.length - missingNotes.length,
        missingNotes: missingNotes.slice(0, 20),
        missingNotesTotal: missingNotes.length,
        travelCount: travelShifts.length,
        checksDone: travelShifts.length - missingChecks.length,
        missingChecks: missingChecks.slice(0, 20),
        missingChecksTotal: missingChecks.length,
        unsuccessful: unsuccessful.length,
        pending: shifts.filter((s) => s.approval_status === 'Pending Approval'),
        approved: shifts.filter((s) => s.approval_status === 'Approved').length,
        rejected: shifts.filter((s) => s.approval_status === 'Rejected').length,
        notClocked: shifts.filter((s) => !s.clock_in).length,
      });
    } catch (failure) {
      setData(null); setError(failure.message || 'Operations overview unavailable.');
    } finally {
      setLoading(false);
    }
  }, [range,canReviewVehicleChecks]);

  useEffect(() => { load(); }, [load]);

  const Stat = ({ icon: Icon, tone, label, value }) => (
    <div className="flex items-center gap-2">
      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
      <span className="text-sm font-bold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );

  return (
    <Card>
      <CardContent className="p-5 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <span className="gradient-brand flex h-7 w-7 items-center justify-center rounded-lg text-white"><ClipboardCheck className="h-4 w-4" /></span>
            <p className="text-sm font-bold">Operations overview</p>
          </div>
          <div className="flex-1" />
          <Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="w-36" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="w-36" />
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refresh'}</Button>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error} Totals are unavailable; refresh to retry.</p>}
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : !data ? null : (
          <>
            {/* Shift notes */}
            <div className="rounded-xl border border-border/60 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><StickyNote className="h-4 w-4 text-brand" /><p className="text-sm font-bold">Shift notes</p></div>
                <div className="flex flex-wrap items-center gap-4">
                  <Stat icon={CheckCircle2} tone="bg-safe/10 text-safe" label="exact notes linked" value={data.notesDone} />
                  <Stat icon={AlertTriangle} tone="bg-warning/10 text-warning" label="need association review" value={data.missingNotesTotal} />
                </div>
              </div>
              {data.missingNotes.length === 0 ? (
                <p className="text-xs text-muted-foreground">Every loaded completed shift has an unchanged, explicitly associated service note. This does not authorise billing.</p>
              ) : (
                <div className="space-y-1">
                  {data.missingNotes.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/5 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold tabular-nums">{format(new Date(s.date), 'd MMM yyyy')}</span>
                      <span>{s.participant_name || 'No participant'}</span>
                      <span className="text-muted-foreground">{s.employee_name || 'Unassigned'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ServiceEvidenceLinker shifts={data.shifts} onChanged={load} />

            {/* Car safety checks */}
            {canReviewVehicleChecks ? <div className="rounded-xl border border-border/60 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Car className="h-4 w-4 text-warning" /><p className="text-sm font-bold">Vehicle check review</p><Badge variant="secondary">{data.travelCount} completed shift(s) reviewed</Badge></div>
                <div className="flex flex-wrap items-center gap-4">
                  <Stat icon={CheckCircle2} tone="bg-safe/10 text-safe" label="verified successful check" value={data.checksDone} />
                  <Stat icon={AlertTriangle} tone="bg-warning/10 text-warning" label="no verified pass" value={data.missingChecksTotal} />
                <Stat icon={AlertTriangle} tone="bg-destructive/10 text-destructive" label="latest check unsuccessful" value={data.unsuccessful} />
                </div>
              </div>
              <p className="mb-2 text-xs text-muted-foreground">A missing check is not proof that transport occurred. Confirm service requirements and review the linked inspection evidence.</p>
              {data.missingChecks.length === 0 ? (
                <p className="text-xs text-muted-foreground">All loaded completed shifts have a verified successful linked worker inspection. This is not independent vehicle roadworthiness certification.</p>
              ) : (
                <div className="space-y-1">
                  {data.missingChecks.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/5 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold tabular-nums">{format(new Date(s.date), 'd MMM yyyy')}</span>
                      <span>{s.employee_name || 'Unassigned'}</span>
                      <span className="text-muted-foreground">→ {s.participant_name || 'No participant'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Company-wide vehicle check totals require an authorised vehicle-check reviewer. Your own inspections remain available in the worker check form.</p>}

            {/* Clock in/out approvals */}
            <div className="rounded-xl border border-border/60 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-teal" /><p className="text-sm font-bold">Clock in / out &amp; approvals</p></div>
                <div className="flex flex-wrap items-center gap-4">
                  <Stat icon={Clock} tone="bg-warning/10 text-warning" label="awaiting approval" value={data.pending.length} />
                  <Stat icon={CheckCircle2} tone="bg-safe/10 text-safe" label="approved" value={data.approved} />
                  <Stat icon={AlertTriangle} tone="bg-destructive/10 text-destructive" label="rejected" value={data.rejected} />
                  <Stat icon={AlertTriangle} tone="bg-muted text-muted-foreground" label="not clocked in" value={data.notClocked} />
                </div>
              </div>
              {data.pending.length === 0 ? (
                <p className="text-xs text-muted-foreground">No clocked hours awaiting approval in this period.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={onOpenApprovals}>Open approvals ({data.pending.length})</Button>
                  <p className="text-xs text-muted-foreground">First pending: {format(new Date(data.pending[0].date), 'd MMM')} · {data.pending[0].employee_name || 'Unassigned'}</p>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
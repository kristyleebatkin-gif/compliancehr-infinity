import { confirmDelete } from '@/lib/confirmDelete';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import withEmployeeView from '@/components/withEmployeeView';
import EmployeeRoster from '@/components/employee/EmployeeRoster';
export default withEmployeeView(ScopedRostering, EmployeeRoster);

function ScopedRostering(props) {
  const { user } = useRole();
  return <Rostering key={JSON.stringify([user?.id, user?.tenant_id || user?.data?.tenant_id, user?.role, props.profile?.id, props.profileKind])} {...props} />;
}
import VehicleSafetyCheckPanel from '@/components/rostering/VehicleSafetyCheckPanel';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { canRetainRosterGoal } from '@/lib/goalLineageHold';
import { confirmedRosterRecipients } from '@/lib/rosterRecipientIdentity';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '@/lib/useRole';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import ModuleShell from '@/components/module/ModuleShell';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { CalendarRange, ChevronLeft, ChevronRight, CalendarClock, Download } from 'lucide-react';
import { downloadCsv, fetchAllRecords } from '@/lib/csvExport';
import { addDays, addMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth, format } from 'date-fns';
import RosterBoard from '@/components/rostering/RosterBoard';
import RosterWeekToolbar from '@/components/rostering/RosterWeekToolbar';
import ShiftForm from '@/components/rostering/ShiftForm';
import ShiftList from '@/components/rostering/ShiftList';
import ApprovalsPanel from '@/components/rostering/ApprovalsPanel';
import { workforce } from '@/lib/workforceClient';
import { assignmentProblem, splitAssignable } from '@/lib/rosterBulkSafety';
import { readAssignmentContext } from '@/lib/rosterAssignmentContext';
import AvailabilityPanel, { AvailabilityFormDialog } from '@/components/rostering/AvailabilityPanel';
import FillShiftDialog from '@/components/rostering/FillShiftDialog';
import ShiftCalendar from '@/components/rostering/ShiftCalendar';
import RosterExceptions from '@/components/rostering/RosterExceptions';
import RosterWeeklySignOff from '@/components/rostering/RosterWeeklySignOff';
import BulkShiftEditor from '@/components/rostering/BulkShiftEditor';
import PayrollReport from '@/components/rostering/PayrollReport';
import PayrollHub from '@/components/payroll/PayrollHub';
import RosterDashboardNavigation from '@/components/rostering/RosterDashboardNavigation';
import SecondScreenSwitch from '@/components/shared/SecondScreenSwitch';
import LiveRegulatorPosters from '@/components/regulatory/LiveRegulatorPosters';
import ShiftPatterns from '@/components/rostering/ShiftPatterns';
import ParticipantShiftDetails from '@/components/rostering/ParticipantShiftDetails';
import CoverageHeatMap from '@/components/rostering/CoverageHeatMap';
import RosterSuggestions from '@/components/rostering/RosterSuggestions';
import RosterLabourForecast from '@/components/rostering/RosterLabourForecast';
import CalendarSyncDialog from '@/components/rostering/CalendarSyncDialog';
import RosterOpsOverview from '@/components/rostering/RosterOpsOverview';
import RosterLeaveFeed from '@/components/rostering/RosterLeaveFeed';
import BestInClassBenchmarkSuite from '@/components/operations/BestInClassBenchmarkSuite';
import { RefreshCw } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { expandRecurrence, validRosterRange, confirmationCounts } from '@/lib/rostering';

const StatCard = ({ icon: Icon, label, value, tone }) => (
  <Card>
    <CardContent className="flex items-center gap-1.5 px-2 py-1.5">
      <div className={`rounded-lg p-1.5 ${tone}`}><Icon className="h-4 w-4" /></div>
      <div className="min-w-0">
        <p className="text-base font-bold leading-5">{value}</p>
        <p className="text-[11px] leading-4 text-muted-foreground">{label}</p>
      </div>
    </CardContent>
  </Card>
);

function Rostering({ profile, profileKind, ourView = false, embedded = false } = {}) {
  const scope = useMemo(() => profile ? { [profileKind === 'participant' ? 'participant_name' : 'employee_name']: profile.full_name } : {}, [profile?.full_name, profileKind]);
  const exportShiftRegister = async () => {
    const rows = await fetchAllRecords(base44.entities.Shift, scope, '-date');
    downloadCsv('Shift-Register.csv', [
      { key: 'date', label: 'Date' }, { key: 'employee_name', label: 'Employee' },
      { key: 'participant_name', label: 'Participant' }, { key: 'start_time', label: 'Start Time' },
      { key: 'end_time', label: 'End Time' }, { key: 'status', label: 'Status' },
      { key: 'service_type', label: 'Service Type' }, { key: 'funding_source', label: 'Funding Source' },
      { key: 'location', label: 'Location' }, { key: 'break_minutes', label: 'Unpaid Break (min)' },
      { key: 'travel_km', label: 'Travel (km)' }, { key: 'billable_rate', label: 'Billable Rate' },
      { key: 'approval_status', label: 'Approval Status' }, { key: 'invoiced', label: 'Invoiced' },
      { key: 'notes', label: 'Notes' },
    ], rows);
  };

  const [tab, setTab] = useState('roster');
  const [weekStart, setWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [calFrom, setCalFrom] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [calTo, setCalTo] = useState(format(addDays(new Date(), 30), 'yyyy-MM-dd'));
  const [calStaff, setCalStaff] = useState('');
  const [saving, setSaving] = useState(false);

  const [staff, setStaff] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [listRange, setListRange] = useState({ from: format(addDays(new Date(), -30), 'yyyy-MM-dd'), to: format(addDays(new Date(), 90), 'yyyy-MM-dd') });

  const [formOpen, setFormOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [fillShift, setFillShift] = useState(null);
  const [fillData, setFillData] = useState({ shifts: [], availability: [], leaves: [] });
  const [availOpen, setAvailOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [availForm, setAvailForm] = useState({ staff_name: '', type: 'Unavailable', date: '', start_time: '', end_time: '', all_day: false, notes: '' });

  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(false);
  const [myName, setMyName] = useState('');
  const { toast } = useToast();

  const loadStats = useCallback(async () => {
    setStatsError(false);
    const mon = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const sun = format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const in14 = format(addDays(new Date(), 14), 'yyyy-MM-dd');
    try {
      const [week, unfilled, pending, completed, awaitingConfirmation] = await Promise.all([
        base44.entities.Shift.count({ ...scope, date: { $gte: mon, $lte: sun } }),
        profileKind === 'staff' ? Promise.resolve(0) : base44.entities.Shift.count({ ...scope, date: { $gte: format(new Date(), 'yyyy-MM-dd'), $lte: in14 }, status: { $ne: 'Cancelled' }, employee_name: { $in: [null, ''] } }),
        base44.entities.Shift.count({ ...scope, approval_status: 'Pending Approval' }),
        base44.entities.Shift.count({ ...scope, status: 'Completed', date: { $gte: mon, $lte: sun } }),
        base44.entities.Shift.count({ ...scope, staff_confirmation: 'Pending Confirmation', date: { $gte: format(new Date(), 'yyyy-MM-dd'), $lte: in14 } }),
      ]);
      setStats({ week, unfilled, pending, completed, awaitingConfirmation });
    } catch (error) {
      console.error('Unable to load shift summary counts', error);
      setStats(null);
      setStatsError(true);
    }
  }, [scope, profileKind]);

  // Key each read by identity, profile, view and date range. A failed or superseded
  // request cannot display another range or a partial page as a complete roster.
  const { user } = useRole();
  const weekRange = { from: format(weekStart, 'yyyy-MM-dd'), to: format(endOfWeek(weekStart, { weekStartsOn: 1 }), 'yyyy-MM-dd') };
  const range = tab === 'roster' ? weekRange : tab === 'calendar' ? { from: calFrom, to: calTo } : listRange;
  const usesRegister = ['roster', 'calendar', 'shifts', 'approvals'].includes(tab);
  const validRange = tab === 'approvals' || validRosterRange(range.from, range.to);
  const query = tab === 'approvals' ? { ...scope, approval_status: 'Pending Approval' }
    : { ...scope, date: { $gte: range.from, $lte: range.to }, ...(tab === 'calendar' && calStaff && profileKind !== 'staff' ? { employee_name: calStaff } : {}) };
  const shiftRegister = useQuery({
    queryKey: ['roster-register', user?.id, user?.tenant_id || user?.data?.tenant_id, user?.role, profile?.id, profileKind, tab, query],
    enabled: Boolean(user?.id && usesRegister && validRange),
    queryFn: async () => {
      const result = await readDashboardCollection((options) => base44.entities.Shift.filter(query, { sort: tab === 'shifts' || tab === 'approvals' ? '-date' : 'date', ...options }));
      if (result.error) throw new Error(result.error);
      return result.items;
    },
    placeholderData: undefined,
  });
  const loading = usesRegister && validRange && (shiftRegister.isPending || shiftRegister.isFetching);
  const registerError = !validRange ? 'Choose a valid start and end date.' : shiftRegister.isError ? 'Shifts could not be loaded completely. Retry the request.' : null;
  const rows = !loading && !registerError && validRange ? shiftRegister.data || [] : [];
  const boardShifts = tab === 'roster' || tab === 'calendar' ? rows : [];
  const listShifts = tab === 'shifts' ? rows : [];
  const approvalShifts = tab === 'approvals' ? rows : [];
  const renderRegisterError = () => <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    {registerError}{validRange && <button type="button" className="ml-3 min-h-9 font-semibold underline" onClick={() => shiftRegister.refetch()}>Retry</button>}
  </div>;

  useEffect(() => {
    Promise.all([
      base44.auth.me(),
      readDashboardCollection(options => base44.entities.StaffProfile.filter({ status: 'Active', ...(profileKind === 'staff' ? { id: profile.id } : {}) }, { sort: 'full_name', ...options })),
      base44.entities.ParticipantProfile.filter({ status: 'Active', ...(profileKind === 'participant' ? { id: profile.id } : {}), ...(ourView ? { admin_approved: true } : {}) }, { sort: 'full_name', limit: 100, fields: ['full_name'] }),
      loadStats(),
    ]).then(([me, s, p]) => {
      setMyName(me?.full_name || '');
      const names = s.error ? [] : s.items.map(i => i.full_name).filter(Boolean);
      setStaff(names.filter(n => names.filter(v => v === n).length === 1));
      setParticipants(p.items.map((i) => i.full_name));
    }).catch((e) => console.error(e));
  }, [loadStats, ourView]);

  const refresh = () => { loadStats(); if (usesRegister && validRange) return shiftRegister.refetch(); };

  const setCalPreset = (preset) => {
    const today = new Date();
    if (preset === 'week') {
      setCalFrom(format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd'));
      setCalTo(format(endOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd'));
    } else if (preset === 'month') {
      setCalFrom(format(startOfMonth(today), 'yyyy-MM-dd'));
      setCalTo(format(endOfMonth(today), 'yyyy-MM-dd'));
    } else {
      const days = preset === 'next7' ? 7 : 30;
      setCalFrom(format(today, 'yyyy-MM-dd'));
      setCalTo(format(addDays(today, days - 1), 'yyyy-MM-dd'));
    }
  };

  const openNew = (date) => { setEditingShift(null); setPrefillDate(date || null); setFormOpen(true); };
  const [prefillDate, setPrefillDate] = useState(null);

  const openEdit = (shift) => { setEditingShift(shift); setFormOpen(true); };

  const saveShift = async (data) => {
    setSaving(true);
    try {
      const scopedData = { ...data, ...scope };
      Object.assign(scopedData, await confirmedRosterRecipients(base44,scopedData,getClientTenantContext().tenantId));
      if(!canRetainRosterGoal(editingShift,scopedData))throw new Error('Historical goal identity cannot be confirmed. Clear the historical goal label explicitly before saving.');
      // Correcting notes or status on an existing assignment is not a new assignment.
      const sameAssignment = editingShift && !(['Cancelled','Missed','Completed'].includes(editingShift.status) && ['Scheduled','In Progress'].includes(scopedData.status)) && ['employee_name', 'staff_profile_id', 'participant_id', 'date', 'start_time', 'end_time'].every((k) => (editingShift[k] || '') === (scopedData[k] || ''));
      if (scopedData.employee_name && scopedData.status !== 'Cancelled' && !sameAssignment) {
        const dates = editingShift ? [scopedData.date] : expandRecurrence(scopedData, scopedData.repeat_rule, scopedData.repeat_until);
        const context = await readAssignmentContext(dates[0], dates[dates.length - 1]);
        for (const date of dates) {
          const candidate = { ...scopedData, date, id: editingShift?.id || 'candidate-' + date };
          const problem = assignmentProblem(candidate, context);
          if (problem) throw new Error(`${problem} (${date}).`);
        }
      }
      if (editingShift) {
        const { repeat_rule, repeat_until, ...fields } = scopedData;
        const record = await base44.entities.Shift.update(editingShift.id, fields);
        if (record?.id !== editingShift.id) throw new Error('Shift update not confirmed; refresh before retrying.');
      } else {
        const dates = expandRecurrence(scopedData, scopedData.repeat_rule, scopedData.repeat_until);
        const base = { ...scopedData, repeat_rule: scopedData.repeat_rule, repeat_until: scopedData.repeat_rule !== 'none' ? scopedData.repeat_until : undefined };
        if (dates.length === 1) {
          const record = await base44.entities.Shift.create({ ...base, date: dates[0] });
          if (!record?.id) throw new Error('Shift creation not confirmed; refresh the roster before retrying.');
        } else {
          const response = await base44.entities.Shift.bulkCreate(dates.map(d => ({ ...base, date: d })));
          const receipts = Array.isArray(response) ? response : response?.items;
          if (!Array.isArray(receipts) || receipts.length !== dates.length || receipts.some(r => !r?.id)) throw new Error('Not all repeating shift receipts could be confirmed. Check the roster before retrying to avoid duplicates.');
        }
      }
      setFormOpen(false);
      setPrefillDate(null);
      await refresh();
    } catch (error) {
      toast({ title: 'Shift could not be saved', description: error?.message || 'Review the shift and retry.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const deleteShift = async (shift) => { if (!(await confirmDelete('this shift'))) return;
    await base44.entities.Shift.delete(shift.id);
    await refresh();
  };

  // Autocomplete the roster: copy last week's shifts into the viewed week,
  // skipping anything already rostered at the same day/staff/start time.
  const repeatLastWeek = async () => {
    setSaving(true);
    try {
      const prevStart = addDays(weekStart, -7);
      const week = (start) => ({ ...scope, date: { $gte: format(start, 'yyyy-MM-dd'), $lte: format(endOfWeek(start, { weekStartsOn: 1 }), 'yyyy-MM-dd') } });
      const [prevPage, existingPage] = await Promise.all([prevStart, weekStart].map((start) =>
        readDashboardCollection((options) => base44.entities.Shift.filter(week(start), { sort: 'date', ...options }))));
      if (prevPage.error || existingPage.error) throw new Error('Both weeks could not be read completely. Nothing was copied.');
      const existing = new Set(existingPage.items.map((s) => `${s.date}|${s.employee_name || ''}|${s.start_time || ''}`));
      const toCreate = prevPage.items
        .filter((s) => s.status !== 'Cancelled')
        .map((s) => ({ ...s, date: format(addDays(new Date(s.date + 'T00:00:00'), 7), 'yyyy-MM-dd') }))
        .filter((s) => !existing.has(`${s.date}|${s.employee_name || ''}|${s.start_time || ''}`))
        .map((s) => {
          const { id, created_date, updated_date, created_by_id, status, clock_in, clock_out, clock_in_location, clock_out_location, location_verified, approval_status, staff_confirmation, invoiced, invoice_id, reminder_sent, ...fields } = s;
          return { ...fields, status: 'Scheduled', staff_confirmation: 'Pending Confirmation', approval_status: 'Not Required', invoiced: false };
        });
      if (toCreate.length === 0) {
        toast({ title: 'Nothing to copy', description: 'Last week was empty or all of its shifts are already rostered this week.' });
      } else {
        if(toCreate.some(shift=>!canRetainRosterGoal(null,shift)))throw new Error('A copied shift contains an unverified historical goal label. Create new shifts without goal links; existing records are unchanged.');
        const { shifts, unassigned } = splitAssignable(toCreate, await readAssignmentContext(weekRange.from, weekRange.to));
        await base44.entities.Shift.bulkCreate(shifts);
        toast({
          title: unassigned.length ? `${unassigned.length} of ${shifts.length} copied shifts need a worker` : `${shifts.length} shift${shifts.length === 1 ? '' : 's'} copied from last week`,
          description: unassigned.length ? unassigned.slice(0, 3).map((u) => `${u.shift.date}: ${u.reason}`).join('. ') : 'Leave, availability, clashes and worker screening were checked.',
          variant: unassigned.length ? 'destructive' : undefined,
        });
      }
      await refresh();
    } catch (error) {
      toast({ title: 'Last week was not copied', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const advance = async (shift) => {
    const now = new Date().toISOString();
    if (shift.status === 'Scheduled') {
      await base44.entities.Shift.update(shift.id, { status: 'In Progress', clock_in: now });
    } else if (shift.status === 'In Progress') {
      await base44.entities.Shift.update(shift.id, { status: 'Completed', clock_out: now, approval_status: 'Pending Approval' });
    }
    await refresh();
  };

  const confirmShift = async (shift) => {
    await base44.entities.Shift.update(shift.id, { staff_confirmation: 'Confirmed' });
    await refresh();
  };

  const openFill = async (shift) => {
    try { setFillData(await readAssignmentContext(shift.date)); setFillShift(shift); }
    catch (e) { toast({ title: 'Assignment checks unavailable', description: e.message, variant: 'destructive' }); }
  };

  const saveAvailability = async () => {
    setSaving(true);
    try {
      const result = await workforce('createAvailability', { staff_name: availForm.staff_name, data: availForm });
      if (!result.record?.id) throw new Error('Availability entry not confirmed.');
      setAvailForm({ staff_name: '', type: 'Unavailable', date: '', start_time: '', end_time: '', all_day: false, notes: '' });
      setAvailOpen(false);
    } catch (e) {
      toast({ title: 'Availability could not be saved', description: e.response?.data?.error || e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={embedded ? 'space-y-4' : 'mx-auto w-full max-w-[1440px] space-y-4'}>
      {!embedded && (
        <>
          <SecondScreenSwitch current="roster" />
          <LiveRegulatorPosters />
        </>
      )}
      {!embedded && <VehicleSafetyCheckPanel />}
      <Tabs value={tab} onValueChange={setTab}>
        <ModuleShell
          embedded={embedded}
          icon={CalendarRange}
          title="Rostering & Shift Management"
          subtitle="Roster board, shift register, timesheet approvals and staff availability."
          moduleKey="rostering"
          workspaceKey="rostering"
          workspaceLabel="Rostering & Shifts"
          insightModule="rostering"
          tabs={<RosterDashboardNavigation profile={profile} profileKind={profileKind} />}
          actions={
            <>
              <Button size="sm" onClick={() => openNew()}>
                <PlusIcon />Schedule Shift
              </Button>
              <Button size="sm" variant="outline" onClick={exportShiftRegister}>
                <Download className="mr-1.5 h-4 w-4" />Export Shift Register (CSV)
              </Button>
            </>
          }
          small={[
            ['Shifts this week', stats?.week],
            ['Completed this week', stats?.completed],
            ['Unfilled (next 14 days)', stats?.unfilled],
            ['Awaiting approval', stats?.pending],
            ['Awaiting confirmation', stats?.awaitingConfirmation],
          ].map(([label, value]) => (
            <div key={label}><p className="text-[11px] font-semibold uppercase tracking-wide">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{stats ? value : statsError ? '—' : '…'}</p></div>
          ))}
        >

        {statsError && <p role="alert" className="mb-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive">Shift summary counts are unavailable. <button type="button" className="underline" onClick={loadStats}>Retry</button></p>}
        <TabsContent value="roster" className="mt-4 space-y-4">
          <RosterWeekToolbar weekStart={weekStart} onWeekChange={setWeekStart} onRepeat={repeatLastWeek} onSchedule={() => openNew()} saving={saving} />
          {!profile && <RosterSuggestions onReview={openFill} />}
          {registerError ? renderRegisterError() : loading ? (
            <Loading />
          ) : (
            <RosterBoard weekStart={weekStart} shifts={boardShifts} onAdd={(date) => { setEditingShift(null); setPrefillDate(date); setFormOpen(true); }} onEdit={openEdit} />
          )}
          {!profile && !loading && !registerError && <><RosterWeeklySignOff shifts={boardShifts} weekStart={weekStart} />
          <RosterExceptions shifts={boardShifts} onEdit={openEdit} />
          <RosterLabourForecast shifts={boardShifts} /></>}
        </TabsContent>

        {!profile && (
          <TabsContent value="benchmark" className="mt-4">
            <BestInClassBenchmarkSuite onRefresh={refresh} />
          </TabsContent>
        )}

        <TabsContent value="calendar" className="mt-4 space-y-4">
          <div className="module-filter-bar flex flex-wrap items-center">
            <Button variant="outline" size="sm" onClick={() => { const t = format(new Date(), 'yyyy-MM-dd'); setCalFrom(t); setCalTo(t); }} title="Today only">Today</Button>
            <Button variant="outline" size="sm" onClick={() => setCalPreset('week')}>This week</Button>
            <Button variant="outline" size="sm" onClick={() => setCalPreset('month')}>This month</Button>
            <Button variant="outline" size="sm" onClick={() => setCalPreset('next7')}>Next 7 days</Button>
            <Button variant="outline" size="sm" onClick={() => setCalPreset('next30')}>Next 30 days</Button>
            <Select value={calStaff || 'all'} onValueChange={(v) => setCalStaff(v === 'all' ? '' : v)}>
              <SelectTrigger aria-label="Filter calendar by staff" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All staff</SelectItem>
                {staff.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input aria-label="Calendar start date" type="date" value={calFrom} onChange={(e) => setCalFrom(e.target.value)} className="w-36" />
            <span className="text-sm text-muted-foreground">to</span>
            <Input aria-label="Calendar end date" type="date" value={calTo} onChange={(e) => setCalTo(e.target.value)} className="w-36" />
            <Button variant="outline" size="icon" aria-label="Previous month" disabled={!validRosterRange(calFrom, calFrom)} onClick={() => { const prev = addMonths(new Date(calFrom + 'T00:00:00'), -1); setCalFrom(format(startOfMonth(prev), 'yyyy-MM-dd')); setCalTo(format(endOfMonth(prev), 'yyyy-MM-dd')); }}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="Next month" disabled={!validRosterRange(calFrom, calFrom)} onClick={() => { const next = addMonths(new Date(calFrom + 'T00:00:00'), 1); setCalFrom(format(startOfMonth(next), 'yyyy-MM-dd')); setCalTo(format(endOfMonth(next), 'yyyy-MM-dd')); }}><ChevronRight className="h-4 w-4" /></Button>
          </div>

          {!loading && !registerError && <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-brand/10 text-brand border-transparent">{boardShifts.length} shifts</Badge>
            <Badge className="bg-warning/10 text-warning border-transparent">
              {boardShifts.filter((s) => !s.employee_name).length} unassigned
            </Badge>
            <Badge className="bg-teal/10 text-teal border-transparent">
              {new Set(boardShifts.map((s) => s.employee_name).filter(Boolean)).size} staff rostered
            </Badge>
            <Badge className="bg-warning/10 text-warning border-transparent">
              {confirmationCounts(boardShifts).pending} awaiting confirmation
            </Badge>
            <div className="flex-1" />
            <Button variant="outline" size="sm" onClick={() => setSyncOpen(true)}><RefreshCw className="mr-2 h-3.5 w-3.5" /> Sync calendar</Button>
            <Button onClick={() => openNew()}><PlusIcon /> Schedule shift</Button>
          </div>}
          {registerError ? renderRegisterError() : loading ? (
            <Loading />
          ) : (
            <ShiftCalendar from={calFrom} to={calTo} shifts={boardShifts} onAdd={(date) => { setEditingShift(null); setPrefillDate(date); setFormOpen(true); }} onEdit={openEdit} onConfirm={confirmShift} myName={myName} />
          )}
        </TabsContent>

        <TabsContent value="shifts" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="Shift register start date" type="date" value={listRange.from} onChange={(e) => setListRange({ ...listRange, from: e.target.value })} className="w-36" />
            <span className="text-sm text-muted-foreground">to</span>
            <Input aria-label="Shift register end date" type="date" value={listRange.to} onChange={(e) => setListRange({ ...listRange, to: e.target.value })} className="w-36" />
            <Button variant="outline" onClick={() => setBulkOpen(true)}>Bulk edit</Button>
            <div className="flex-1" />
            <Button onClick={() => openNew()}><PlusIcon /> Schedule shift</Button>
          </div>
          {registerError ? renderRegisterError() : loading ? (
            <Loading />
          ) : (
            <ShiftList shifts={listShifts} onEdit={openEdit} onDelete={deleteShift} onAdvance={advance} />
          )}
        </TabsContent>

        <TabsContent value="approvals" className="mt-4">
          {registerError ? renderRegisterError() : loading ? <Loading /> : <ApprovalsPanel shifts={approvalShifts} onChanged={refresh} />}
        </TabsContent>

        <TabsContent value="ops" className="mt-4">
          <RosterOpsOverview onOpenApprovals={() => setTab('approvals')} />
        </TabsContent>

        <TabsContent value="coverage" className="mt-4">
          <CoverageHeatMap />
        </TabsContent>

        <TabsContent value="availability" className="mt-4">
          <AvailabilityPanel staff={staff} staffName={profileKind === 'staff' ? profile.full_name : undefined} />
        </TabsContent>

        {!profile && <TabsContent value="leave" className="mt-4">
          <RosterLeaveFeed />
        </TabsContent>}

        {profileKind !== 'participant' && !profile && <TabsContent value="payroll" className="mt-4">
          <div className="space-y-4"><PayrollHub embedded /><PayrollReport /></div>
        </TabsContent>}

        <TabsContent value="patterns" className="mt-4">
          <ShiftPatterns />
        </TabsContent>

        <TabsContent value="shift-details" className="mt-4">
          <ParticipantShiftDetails />
        </TabsContent>
        </ModuleShell>
      </Tabs>

      {formOpen && (
        <ShiftForm open={formOpen} onOpenChange={setFormOpen} shift={editingShift} prefillDate={prefillDate} scope={scope} onSave={saveShift} saving={saving} />
      )}

      {Boolean(fillShift) && (
        <FillShiftDialog
          open={Boolean(fillShift)}
          onOpenChange={(o) => { if (!o) setFillShift(null); }}
          shift={fillShift || {}}
          assignmentContext={fillData}
          recheck={() => readAssignmentContext(fillShift.date)}
          staff={staff}
          onFilled={refresh}
        />
      )}

      {availOpen && (
        <AvailabilityFormDialog open={availOpen} onOpenChange={setAvailOpen} form={availForm} setForm={setAvailForm} onSave={saveAvailability} saving={saving} staff={staff} />
      )}

      {syncOpen && <CalendarSyncDialog open={syncOpen} onOpenChange={setSyncOpen} />}
      {bulkOpen && <BulkShiftEditor open={bulkOpen} onOpenChange={setBulkOpen} staff={staff} onChanged={refresh} />}
    </div>
  );
}

const PlusIcon = () => <CalendarClock className="mr-2 h-4 w-4" />;
const Loading = () => <div role="status" className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground"><div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />Loading shifts…</div>;
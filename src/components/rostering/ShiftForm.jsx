import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { base44 } from '@/api/base44Client';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { SERVICE_TYPES, FUNDING_SOURCES, SHIFT_STATUSES, availabilityForDate, shiftHours, validRosterRange, expandRecurrence } from '@/lib/rostering';

const AVAILABILITY_LABEL = {
  available: { text: 'Availability recorded', cls: 'bg-safe/10 text-safe' },
  unavailable: { text: 'Unavailable', cls: 'bg-destructive/10 text-destructive' },
  none: null,
};

const BLANK = {
  employee_name: '', participant_name: '', date: '', start_time: '', end_time: '',
  status: 'Scheduled', service_type: '', funding_source: '', location: '',
  location_lat: '', location_lng: '',
  notes: '', break_minutes: '', travel_km: '', billable_rate: '', support_item_number: '', participant_goal: '',
  repeat_rule: 'none', repeat_until: '', approval_status: 'Not Required',
};

export default function ShiftForm({ open, onOpenChange, shift, prefillDate, scope, onSave, saving }) {
  const editing = Boolean(shift && shift.id);
  const [form, setForm] = useState(BLANK);
  const [staff, setStaff] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [availabilityError, setAvailabilityError] = useState('');
  const [clearancesByStaff, setClearancesByStaff] = useState({});
  const [directoryError, setDirectoryError] = useState('');
  const [participantDirectoryReady, setParticipantDirectoryReady] = useState(false);
  const [participantDirectoryFailed, setParticipantDirectoryFailed] = useState(false);
  const [clearanceReadError, setClearanceReadError] = useState(false);
  const [overrideExpiredClearance, setOverrideExpiredClearance] = useState(false);
  const [goalRead, setGoalRead] = useState({ participant: '', items: [], error: '', loading: false });

  useEffect(() => {
    if (!open || !validRosterRange(form.date, form.date)) { setAvailability([]); return; }
    let cancelled = false;
    setAvailability([]); setAvailabilityError('');
    const next = new Date(form.date + 'T00:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
    readDashboardCollection((options) => base44.entities.StaffAvailability.filter({ date: { $gte: form.date, $lte: next.toISOString().slice(0, 10) }, archived: { $ne: true } }, options))
      .then(({ items, error }) => { if (!cancelled) { setAvailability(items); setAvailabilityError(error || ''); } });
    return () => { cancelled = true; };
  }, [open, form.date]);

  useEffect(() => {
    let cancelled = false;
    if (open) {
      setStaff([]);
      setParticipants([]);
      setParticipantDirectoryReady(false);
      setParticipantDirectoryFailed(false);
      setDirectoryError('');
      setClearancesByStaff({});
      setClearanceReadError(false);
      setForm(shift ? {
        employee_name: shift.employee_name || '', participant_name: shift.participant_name || '',
        date: shift.date || '', start_time: shift.start_time || '', end_time: shift.end_time || '',
        status: shift.status || 'Scheduled', service_type: shift.service_type || '', funding_source: shift.funding_source || '',
        location: shift.location || '', location_lat: shift.location_lat ?? '', location_lng: shift.location_lng ?? '',
        notes: shift.notes || '',
        break_minutes: shift.break_minutes ?? '', travel_km: shift.travel_km ?? '', billable_rate: shift.billable_rate ?? '', support_item_number: shift.support_item_number ?? '',
        participant_goal: shift.participant_goal || '',
        repeat_rule: shift.repeat_rule || 'none', repeat_until: shift.repeat_until || '',
        approval_status: shift.approval_status || 'Not Required',
      } : { ...BLANK, ...scope, date: prefillDate || '' });
      setOverrideExpiredClearance(false);
      readDashboardCollection((options) => base44.entities.StaffProfile.filter({ status: 'Active' }, { sort: 'full_name', fields: ['id', 'full_name'], ...options }))
        .then(({ items, error }) => {
          if (cancelled) return;
          if (error) setDirectoryError('Employee directory could not be fully loaded. Reopen the form to retry.');
          const names = items.map(i => i.full_name).filter(Boolean);
          if (new Set(names).size !== names.length) setDirectoryError('Duplicate employee names exist. Ambiguous workers have been excluded.');
          setStaff(names.filter(n => names.filter(v => v === n).length === 1));
        });
      readDashboardCollection((options) => base44.entities.ParticipantProfile.filter({ status: 'Active' }, { sort: 'full_name', fields: ['id', 'full_name'], ...options }))
        .then(({ items, error }) => {
          if (cancelled) return;
          if (error) setDirectoryError('Participant directory could not be fully loaded. Reopen the form to retry.');
          setParticipantDirectoryReady(!error);
          setParticipantDirectoryFailed(Boolean(error));
          setParticipants(items.map((i) => i.full_name).filter(Boolean));
        });
      Promise.all([
        readDashboardCollection((options) => base44.entities.EmployeeDocument.filter({}, options)),
        readDashboardCollection((options) => base44.entities.Certificate.filter({}, options)),
      ]).then(([empDocsRes, certsRes]) => {
        if (cancelled) return;
        setClearanceReadError(Boolean(empDocsRes.error || certsRes.error));
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const map = Object.create(null);
        const checkItem = (name, docTitle, status, expiry) => {
          if (!name) return;
          if (!map[name]) map[name] = { expired: [], expiring: [] };
          if (['Expired', 'Revoked'].includes(status) || (expiry && expiry < todayStr)) {
            map[name].expired.push(docTitle);
          } else if (status === 'Expiring Soon') {
            map[name].expiring.push(docTitle);
          }
        };
        (empDocsRes?.items || []).forEach((d) =>
          checkItem(d.employee_name, d.document_type || d.title, d.status, d.expiry_date)
        );
        (certsRes?.items || []).forEach((c) =>
          checkItem(c.staff_name, c.module_title || 'Certificate', c.status, c.expiry_date)
        );
        setClearancesByStaff(map);
      });
    }
    return () => { cancelled = true; };
  }, [open, shift, prefillDate, scope]);

  useEffect(() => {
    const participant = form.participant_name;
    setGoalRead({ participant, items: [], error: '', loading: Boolean(open && participant) });
    if (!open || !participant) return;
    if (participantDirectoryFailed) {
      setGoalRead({ participant, items: [], loading: false, error: 'Participant directory could not be fully loaded; goal lookup withheld.' });
      return;
    }
    if (!participantDirectoryReady) return;
    if (participants.filter((name) => name === participant).length !== 1) {
      setGoalRead({ participant, items: [], loading: false, error: 'Participant name is not uniquely matched in the active directory. Confirm the goal in the participant record.' });
      return;
    }
    let cancelled = false;
    readDashboardCollection((options) => base44.entities.Goal.filter({ participant_name: participant }, { sort: '-created_date', fields: ['id', 'goal'], ...options }))
      .then(({ items, error }) => {
        if (!cancelled) setGoalRead({ participant, items: [...new Set(items.map((i) => i.goal).filter(Boolean))], error: error ? 'Goals could not be fully loaded. Reopen the form to retry.' : '', loading: false });
      });
    return () => { cancelled = true; };
  }, [open, form.participant_name, participants, participantDirectoryReady, participantDirectoryFailed]);

  const goalOptions = goalRead.participant === form.participant_name ? goalRead.items : [];
  const displayedGoals = [...new Set([form.participant_goal, ...goalOptions].filter(Boolean))];
  const ambiguousIdentity = Boolean((form.employee_name && staff.filter((name) => name === form.employee_name).length > 1) || (form.participant_name && participants.filter((name) => name === form.participant_name).length > 1));
  const duration = shiftHours(form.start_time, form.end_time);
  const breakMinutes = Number(form.break_minutes || 0);
  let recurrenceError = '';
  if (!editing && form.repeat_rule !== 'none') {
    try { expandRecurrence(form, form.repeat_rule, form.repeat_until); }
    catch (error) { recurrenceError = error.message; }
  }
  const invalidDuration = Boolean((form.start_time || form.end_time) && (!form.start_time || !form.end_time || duration <= 0 || !Number.isFinite(breakMinutes) || breakMinutes < 0 || breakMinutes >= duration * 60));

  const submit = () => {
    onSave({
      employee_name: form.employee_name || '',
      participant_name: form.participant_name || '',
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      status: form.status,
      service_type: form.service_type || undefined,
      funding_source: form.funding_source || undefined,
      location: form.location,
      location_lat: form.location_lat === '' ? undefined : Number(form.location_lat),
      location_lng: form.location_lng === '' ? undefined : Number(form.location_lng),
      notes: form.notes,
      break_minutes: form.break_minutes === '' ? undefined : Number(form.break_minutes),
      travel_km: form.travel_km === '' ? undefined : Number(form.travel_km),
      billable_rate: form.billable_rate === '' ? undefined : Number(form.billable_rate),
      support_item_number: form.support_item_number ? form.support_item_number.trim() : undefined,
      participant_goal: form.participant_goal || '',
      repeat_rule: editing ? undefined : form.repeat_rule,
      repeat_until: form.repeat_rule !== 'none' && !editing ? form.repeat_until : undefined,
      approval_status: form.approval_status,
    });
  };

  const showRepeat = !editing && form.repeat_rule !== 'none';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{editing ? 'Edit shift' : 'New shift'}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Employee</Label>
              <Select
                disabled={Boolean(scope?.employee_name)}
                value={form.employee_name || '__none__'}
                onValueChange={(v) => {
                  const chosen = v === '__none__' ? '' : v;
                  setOverrideExpiredClearance(false);
                  setForm({ ...form, employee_name: chosen });
                }}
              >
                <SelectTrigger aria-label="Employee"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent className="min-w-[15rem]">
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {[...new Set([form.employee_name, ...staff].filter(Boolean))].map((n) => {
                    const avail = AVAILABILITY_LABEL[availabilityForDate(availability, n, form.start_time, form.end_time, form.date)];
                    const clr = clearancesByStaff[n];
                    const hasExpired = clr?.expired?.length > 0;
                    const hasExpiring = !hasExpired && clr?.expiring?.length > 0;
                    return (
                      <SelectItem key={n} value={n}>
                        <span className="flex w-full items-center justify-between gap-2">
                          <span>{n}</span>
                          <span className="flex items-center gap-1">
                            {hasExpired ? (
                              <span className="whitespace-nowrap rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                                Invalid / expired record
                              </span>
                            ) : hasExpiring ? (
                              <span className="whitespace-nowrap rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                Expiring Soon
                              </span>
                            ) : (
                              <span className="whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                Not verified
                              </span>
                            )}
                            {avail && <span className={`whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${avail.cls}`}>{avail.text}</span>}
                          </span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {availabilityError && <p role="alert" className="text-xs text-amber-800">Availability data unavailable. Verify the worker before assigning.</p>}
              {form.employee_name && availabilityForDate(availability, form.employee_name, form.start_time, form.end_time, form.date) === 'unavailable' && (
                <p className="text-xs font-medium text-destructive">{form.employee_name} has marked themselves unavailable on this date.</p>
              )}
              {form.employee_name && clearancesByStaff[form.employee_name]?.expired?.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  <p className="font-extrabold">
                    Smart Roster Screening Gate: {form.employee_name} has invalid or expired record(s) ({clearancesByStaff[form.employee_name].expired.slice(0, 2).join(', ')}).
                  </p>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideExpiredClearance}
                      onChange={(e) => setOverrideExpiredClearance(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-rose-400"
                    />
                    <span>I acknowledge the expired clearance and authorise an administrative override</span>
                  </label>
                </div>
              )}
            </div>
            <div className="grid gap-1.5"><Label>Participant</Label>
              <Select disabled={Boolean(scope?.participant_name)} value={form.participant_name || '__none__'} onValueChange={(v) => setForm({ ...form, participant_name: v === '__none__' ? '' : v, participant_goal: '' })}>
                <SelectTrigger aria-label="Participant"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent><SelectItem value="__none__">None</SelectItem>{[...new Set([form.participant_name, ...participants].filter(Boolean))].map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          {directoryError && <p role="alert" className="text-sm text-destructive">{directoryError}</p>}
          {form.participant_name && (
            <div className="grid gap-1.5">
              <Label>Participant goal</Label>
              <Select value={form.participant_goal || '__none__'} onValueChange={(value) => setForm((f) => ({ ...f, participant_goal: value === '__none__' ? '' : value }))}>
                <SelectTrigger aria-label="Participant goal"><SelectValue placeholder="Select a recorded goal" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No linked goal</SelectItem>
                  {displayedGoals.map((goal) => <SelectItem key={goal} value={goal}>{goal}</SelectItem>)}
                </SelectContent>
              </Select>
              {goalRead.participant === form.participant_name && goalRead.error ? <p role="alert" className="text-xs text-destructive">{goalRead.error}</p>
                : !participantDirectoryReady || goalRead.loading ? <p className="text-xs text-muted-foreground">Checking participant goals…</p>
                : !goalOptions.length ? <p className="text-xs text-muted-foreground">No goals returned for this participant.</p> : null}
              {form.participant_goal && !goalOptions.includes(form.participant_goal) && !goalRead.loading && <p className="text-xs text-muted-foreground">Saved goal retained; its current record has not been verified.</p>}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5"><Label>Date *</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Start</Label><Input aria-label="Start" type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>End</Label><Input aria-label="End" type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Service type</Label>
              <Select value={form.service_type || '__none__'} onValueChange={(v) => setForm({ ...form, service_type: v === '__none__' ? '' : v })}>
                <SelectTrigger aria-label="Service type"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent><SelectItem value="__none__">None</SelectItem>{SERVICE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Funding</Label>
              <Select value={form.funding_source || '__none__'} onValueChange={(v) => setForm({ ...form, funding_source: v === '__none__' ? '' : v })}>
                <SelectTrigger aria-label="Funding"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent><SelectItem value="__none__">None</SelectItem>{FUNDING_SOURCES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Location</Label><Input aria-label="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
                <SelectContent>{SHIFT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Location pin (lat)</Label><Input aria-label="Location pin (lat)" type="number" step="any" placeholder="Optional — enables geofence check" value={form.location_lat} onChange={(e) => setForm({ ...form, location_lat: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Location pin (lng)</Label><Input aria-label="Location pin (lng)" type="number" step="any" placeholder="e.g. 151.2093" value={form.location_lng} onChange={(e) => setForm({ ...form, location_lng: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5"><Label>Break (min)</Label><Input aria-label="Break (min)" type="number" min="0" value={form.break_minutes} onChange={(e) => setForm({ ...form, break_minutes: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Travel (km)</Label><Input aria-label="Travel (km)" type="number" min="0" value={form.travel_km} onChange={(e) => setForm({ ...form, travel_km: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Billable rate ($/hr)</Label><Input aria-label="Billable rate ($/hr)" type="number" min="0" step="0.01" value={form.billable_rate} onChange={(e) => setForm({ ...form, billable_rate: e.target.value })} /></div>
          </div>
          <div className="grid gap-1.5">
            <Label>NDIS support item number</Label>
            <Input aria-label="NDIS support item number"
              placeholder="e.g. 01_011_0107_1_1"
              value={form.support_item_number}
              onChange={(e) => setForm({ ...form, support_item_number: e.target.value })}
              onBlur={async (e) => {
                const number = e.target.value.trim();
                if (!/^\d{2}_\d{3}_\d{4}_\d_\d/.test(number) || form.billable_rate !== '') return;
                try {
                  const found = await base44.entities.NDISPriceGuideItem.filter({ support_item_number: number, active: true }, '-effective_from', 1);
                  const price = Array.isArray(found) ? found[0]?.national_price : found?.items?.[0]?.national_price;
                  if (price != null) setForm((f) => f.support_item_number.trim() === number && f.billable_rate === '' ? { ...f, billable_rate: String(price) } : f);
                } catch { /* price guide not loaded yet: rate stays manual */ }
              }}
            />
            <p className="text-[11px] text-muted-foreground">Fills the rate from the active NDIS price guide. Approved price updates re-price future, un-invoiced shifts with this item.</p>
          </div>
          {!editing && (
            <div className="grid gap-3 rounded-lg border p-3">
              <Label className="font-medium">Repeat</Label>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Pattern</Label>
                  <Select value={form.repeat_rule} onValueChange={(v) => setForm({ ...form, repeat_rule: v })}>
                    <SelectTrigger aria-label="Pattern"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Does not repeat</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="fortnightly">Fortnightly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {showRepeat && (
                  <div className="grid gap-1.5"><Label>Until</Label><Input aria-label="Until" type="date" value={form.repeat_until} onChange={(e) => setForm({ ...form, repeat_until: e.target.value })} /></div>
                )}
              </div>
            </div>
          )}
          <div className="grid gap-1.5"><Label>Notes</Label><Input aria-label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        {(() => {
          const hasExpiredForSelected = Boolean(
            form.employee_name && clearancesByStaff[form.employee_name]?.expired?.length > 0
          );
          const guardrailBlocked = hasExpiredForSelected && !overrideExpiredClearance;
          const hours = invalidDuration ? 0 : Math.max(0, duration - breakMinutes / 60);
          const rate = Number(form.billable_rate) || 0;
          const estCost = hours > 0 && rate > 0 ? (hours * rate).toFixed(2) : null;
          return (
            <>
              {(hours > 0 || form.employee_name) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0A2B6D]">
                  <span>
                    Duration: <strong className="text-[#0072FF]">{hours > 0 ? `${Number(hours.toFixed(2))} hrs` : 'Set times'}</strong>
                  </span>
                  <span>
                    Est. billable amount: <strong className="text-[#5A00D6]">{estCost ? `$${estCost}` : '—'}</strong>
                  </span>
                  <span>
                    Screening evidence:{' '}
                    <strong className={hasExpiredForSelected ? 'text-rose-600' : 'text-muted-foreground'}>
                      {!form.employee_name ? 'Unassigned' : hasExpiredForSelected ? (overrideExpiredClearance ? 'Expired — override requested' : 'Expired — blocked') : clearanceReadError ? 'Read incomplete' : 'Not verified'}
                    </strong>
                  </span>
                </div>
              )}
              {form.employee_name && !hasExpiredForSelected && <p className="text-xs text-muted-foreground">This document check is not proof of eligibility for this shift. Review the workforce screening gate before allocation.</p>}
              {ambiguousIdentity && <p role="alert" className="text-xs text-destructive">More than one active profile has the selected name. Review the records before allocating this shift.</p>}
              {invalidDuration && <p role="alert" className="text-xs text-destructive">Enter valid start and end times and a break shorter than the shift.</p>}
              {recurrenceError && <p role="alert" className="text-xs text-destructive">{recurrenceError}</p>}
              <DialogFooter>
                <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button onClick={submit} disabled={saving || !validRosterRange(form.date, form.date) || guardrailBlocked || ambiguousIdentity || invalidDuration || Boolean(recurrenceError)}>
                  {editing ? 'Save changes' : 'Schedule shift'}
                </Button>
              </DialogFooter>
            </>
          );
        })()}
      </DialogContent>
    </Dialog>
  );
}
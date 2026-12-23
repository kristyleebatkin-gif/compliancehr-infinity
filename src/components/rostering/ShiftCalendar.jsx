import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, UserX, Check, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addDays, differenceInCalendarDays, format, isToday } from 'date-fns';
import { statusTone } from '@/lib/statusStyles';
import { shiftHours, findShiftConflicts, rosterCalendarDates, confirmationCounts } from '@/lib/rostering';

const isMine = (s, myName) => Boolean(myName) && Boolean(s.employee_name) && s.employee_name.toLowerCase() === String(myName).toLowerCase();
const needsConfirm = (s) => Boolean(s.employee_name) && s.staff_confirmation === 'Pending Confirmation';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_GRID_DAYS = 70;

function ShiftChip({ s, onEdit, compact, conflict }) {
  return (
    <button
      type="button"
      onClick={() => onEdit(s)}
      className={`block w-full truncate rounded px-1 py-0.5 text-left leading-tight hover:opacity-80 ${statusTone(s.status)} ${compact ? 'text-[11px]' : 'text-xs'} ${conflict ? 'ring-2 ring-destructive' : ''}`}
      title={`${s.employee_name || 'Unassigned'}${s.participant_name ? ` → ${s.participant_name}` : ''}${s.start_time ? ` · ${s.start_time}${s.end_time ? `–${s.end_time}` : ''}` : ''}${s.employee_name ? ' · ' + (s.staff_confirmation || 'Confirmation not recorded') : ''}${conflict ? ' · ⚠ Overlapping shift' : ''}`}
    >
      {conflict && <AlertTriangle className="mr-0.5 inline h-2.5 w-2.5" />}
      {s.employee_name ? (s.staff_confirmation === 'Confirmed' ? '✓ ' : '') + s.employee_name.split(' ')[0] : <span className="inline-flex items-center gap-0.5"><UserX className="h-2.5 w-2.5" /> Unassigned</span>}
      {s.start_time ? ` ${s.start_time}` : ''}
    </button>
  );
}

function DayCell({ day, shifts, onAdd, onEdit, onConfirm, myName, outside, conflicts }) {
  const key = format(day, 'yyyy-MM-dd');
  const [expanded, setExpanded] = useState(false);
  const counts = confirmationCounts(shifts);
  const pendingCount = counts.pending;
  const confirmedCount = counts.confirmed;
  const conflictCount = shifts.filter((s) => conflicts.has(s.id)).length;
  return (
    <div
      className={`min-h-[84px] rounded-lg border p-1 ${outside ? 'border-transparent bg-muted/30 opacity-50' : 'border-border/60'} ${isToday(day) ? 'ring-1 ring-brand' : ''}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">{format(day, 'd')}</span>
        {!outside && (
          <button type="button" className="rounded p-0.5 hover:bg-accent" onClick={() => onAdd(key)} aria-label={`Add shift for ${format(day, 'EEEE d MMMM')}`}>
            <Plus className="h-3 w-3" />
          </button>
        )}
      </div>
      {shifts.length > 0 && (
        <div className="hidden flex-wrap items-center gap-x-2 px-0.5 text-[11px] font-semibold leading-none sm:flex">
          {confirmedCount > 0 && <span className="text-safe">{confirmedCount} confirmed</span>}
          {pendingCount > 0 && <span className="text-warning">{pendingCount} pending</span>}
          {counts.declined > 0 && <span className="text-destructive">{counts.declined} declined</span>}
          {counts.unassigned > 0 && <span>{counts.unassigned} unassigned</span>}
          {counts.unknown > 0 && <span>{counts.unknown} status unknown</span>}
          {conflictCount > 0 && <span className="text-destructive">{conflictCount} clash</span>}
        </div>
      )}
      <div className="mt-1 space-y-1">
        {(expanded ? shifts : shifts.slice(0, 3)).map((s) => (
          <div key={s.id} className="flex items-start gap-0.5">
            <ShiftChip s={s} onEdit={onEdit} compact conflict={conflicts.has(s.id)} />
            {isMine(s, myName) && needsConfirm(s) && (
              <button type="button" onClick={() => onConfirm(s)} title="Confirm this shift" className="shrink-0 rounded bg-safe/15 px-1 text-[11px] font-bold leading-tight text-safe hover:bg-safe/25">✓</button>
            )}
          </div>
        ))}
        {shifts.length > 3 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="min-h-9 w-full rounded px-1 text-left text-xs font-semibold text-primary underline">{expanded ? 'Show fewer shifts' : `Show ${shifts.length - 3} more shifts`}</button>}
      </div>
    </div>
  );
}

function GridView({ from, to, shifts, onAdd, onEdit, onConfirm, myName }) {
  const conflicts = findShiftConflicts(shifts);
  const gridStart = addDays(from, -((from.getDay() + 6) % 7)); // back to Monday
  const days = differenceInCalendarDays(to, gridStart) + 1;
  const weeks = Math.ceil(days / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
  const key = format(from, 'yyyy-MM-dd');

  return (
    <Card>
      <CardContent className="p-3">
        {conflicts.size > 0 && (
          <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-destructive/10 p-2 text-xs font-semibold text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> {conflicts.size} shift{conflicts.size === 1 ? '' : 's'} overlap for the same staff member — highlighted with a warning ring.
          </p>
        )}
        <div className="overflow-x-auto"><div className="grid min-w-[44rem] grid-cols-7 gap-1">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1 text-center text-xs font-semibold text-muted-foreground">{d}</div>
          ))}
          {cells.map((day) => {
            const k = format(day, 'yyyy-MM-dd');
            const outside = k < key || k > format(to, 'yyyy-MM-dd');
            return <DayCell key={k} day={day} shifts={shifts.filter((s) => s.date === k)} onAdd={onAdd} onEdit={onEdit} onConfirm={onConfirm} myName={myName} outside={outside} conflicts={conflicts} />;
          })}
        </div></div>
      </CardContent>
    </Card>
  );
}

function AgendaView({ from, to, shifts, onAdd, onEdit, onConfirm, myName }) {
  const conflicts = findShiftConflicts(shifts);
  const byDate = {};
  shifts.forEach((s) => { (byDate[s.date] = byDate[s.date] || []).push(s); });
  const dates = Object.keys(byDate).sort();
  const total = differenceInCalendarDays(to, from) + 1;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <p className="text-sm text-muted-foreground">{total} days selected · {dates.length} with shifts · {shifts.length} shifts total</p>
        {dates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No shifts in this date range.</p>
        ) : dates.map((d) => (
          <div key={d} className="rounded-lg border border-border/60 p-3">
            {(() => {
              const counts = confirmationCounts(byDate[d]);
              const pending = counts.pending;
              const confirmed = counts.confirmed;
              const dayClashes = byDate[d].filter((s) => conflicts.has(s.id)).length;
              return (
                <p className="mb-1 text-[11px] font-semibold">
                  {confirmed > 0 && <span className="mr-3 text-safe">{confirmed} confirmed</span>}
                  {pending > 0 && <span className="text-warning">{pending} pending confirmation</span>}
                  {dayClashes > 0 && <span className="ml-3 text-destructive">{dayClashes} overlapping</span>}
                </p>
              );
            })()}
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{format(new Date(d + 'T00:00:00'), 'EEE d MMM yyyy')}</p>
              <button type="button" className="rounded p-0.5 hover:bg-accent" onClick={() => onAdd(d)} title="Add shift">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {byDate[d].map((s) => (
                <div key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEdit(s)}
                  className={`flex flex-1 flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 p-2 text-left hover:bg-accent ${conflicts.has(s.id) ? 'ring-2 ring-destructive bg-destructive/5' : ''}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{s.employee_name || <span className="inline-flex items-center gap-1 text-warning"><UserX className="h-3.5 w-3.5" /> Unassigned</span>}</p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        s.start_time && s.end_time ? `${s.start_time}–${s.end_time}` : s.start_time,
                        s.participant_name,
                        s.location,
                        shiftHours(s.start_time, s.end_time) ? `${shiftHours(s.start_time, s.end_time)}h` : '',
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {conflicts.has(s.id) && <Badge className="border-transparent bg-destructive/10 text-destructive"><AlertTriangle className="mr-1 h-3 w-3" />Overlap</Badge>}
                    <Badge className={statusTone(s.status)}>{s.status}</Badge>
                  </div>
                </button>
                {isMine(s, myName) && needsConfirm(s) && (
                  <Button size="sm" variant="outline" className="shrink-0 border-safe/40 text-safe hover:bg-safe/10" onClick={() => onConfirm(s)}>
                    <Check className="h-3.5 w-3.5" /> Confirm
                  </Button>
                )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function ShiftCalendar({ from, to, shifts, onAdd, onEdit, onConfirm, myName }) {
  const [view, setView] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches ? 'agenda' : 'calendar');
  const dates = rosterCalendarDates(from, to);
  if (!dates) return <p role="alert" className="rounded-lg border bg-card p-3">Choose a valid calendar date range.</p>;
  const span = differenceInCalendarDays(dates.to, dates.from) + 1;
  const gridAvailable = span <= MAX_GRID_DAYS;
  const grid = gridAvailable && view === 'calendar';
  const props = { ...dates, shifts, onAdd, onEdit, onConfirm, myName };
  return <div className="space-y-3">
    <div role="group" aria-label="Calendar display" className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
      <Button variant={grid ? 'default' : 'outline'} aria-pressed={grid} disabled={!gridAvailable} onClick={() => setView('calendar')}>Calendar grid</Button>
      <Button variant={!grid ? 'default' : 'outline'} aria-pressed={!grid} onClick={() => setView('agenda')}>Agenda list</Button>
      {!gridAvailable && <span className="text-xs text-muted-foreground">Calendar grid supports up to 70 days. Agenda shows the selected range.</span>}
    </div>
    {grid ? <GridView {...props} /> : <AgendaView {...props} />}
  </div>;
}

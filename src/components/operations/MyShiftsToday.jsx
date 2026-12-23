import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { CalendarCheck2, CheckCircle2, Clock3, MapPin, PenLine, PlayCircle, RefreshCw, StopCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';

const iso = (date) => format(date, 'yyyy-MM-dd');
const clock = (value) => /^\d{2}:\d{2}$/.test(value || '') ? format(new Date(`2000-01-01T${value}:00`), 'h:mm a') : 'Time not set';
const dayLabel = (date, today) => date === today ? 'Today' : format(new Date(date + 'T00:00:00'), 'EEE d MMM');

const TONES = {
  Scheduled: 'from-[#0072FF] to-[#5A00D6]',
  'In Progress': 'from-[#5A00D6] to-[#FF2E9A]',
  Completed: 'from-[#0A2B6D] to-[#0A2B6D]',
};

function ShiftCard({ shift, today, busy, onAction }) {
  const isToday = shift.date === today;
  const big = 'inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-base font-bold disabled:opacity-60';
  return (
    <li className={`rounded-3xl bg-gradient-to-br ${TONES[shift.status] || TONES.Scheduled} p-5 text-white shadow-lg`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-semibold">{dayLabel(shift.date, today)}</span>
        <span className="text-sm font-semibold">{shift.status}</span>
      </div>
      <p className="mt-3 text-2xl font-extrabold leading-tight">{shift.participant_name || 'Participant to be confirmed'}</p>
      <p className="mt-2 flex items-center gap-2 text-base"><Clock3 className="h-5 w-5 shrink-0" aria-hidden="true" />{clock(shift.start_time)} to {clock(shift.end_time)}</p>
      {shift.service_type && <p className="mt-1 text-sm">{shift.service_type}</p>}
      {shift.location && (
        <a className="mt-1 flex min-h-11 items-center gap-2 text-sm underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shift.location)}`}>
          <MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />{shift.location}
        </a>
      )}
      {shift.notes && <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-white/15 p-3 text-sm">{shift.notes}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {shift.status === 'Scheduled' && isToday && <button type="button" disabled={busy} className={`${big} bg-white text-[#0A2B6D]`} onClick={() => onAction('start', shift.id)}><PlayCircle className="h-6 w-6" aria-hidden="true" />Start shift</button>}
        {shift.status === 'In Progress' && <button type="button" disabled={busy} className={`${big} bg-white text-[#0A2B6D]`} onClick={() => onAction('finish', shift.id)}><StopCircle className="h-6 w-6" aria-hidden="true" />Finish shift</button>}
        {shift.status !== 'Scheduled' && <Link to="/communications" className={`${big} border-2 border-white text-white`}><PenLine className="h-6 w-6" aria-hidden="true" />Write shift note</Link>}
        {shift.status === 'Scheduled' && (shift.staff_confirmation === 'Confirmed'
          ? <span className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><CheckCircle2 className="h-5 w-5" aria-hidden="true" />You confirmed this shift</span>
          : <button type="button" disabled={busy} className={`${big} border-2 border-white text-white`} onClick={() => onAction('confirm', shift.id)}><CheckCircle2 className="h-6 w-6" aria-hidden="true" />I can do this shift</button>)}
      </div>
    </li>
  );
}

export default function MyShiftsToday() {
  const { user } = useRole();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const today = iso(new Date());
  const query = useQuery({
    queryKey: ['my-shifts-week', user?.id, user?.tenant_id, today],
    enabled: Boolean(user?.id),
    retry: false,
    queryFn: async () => {
      const { data } = await base44.functions.invoke('employeeRoster', { action: 'list', from: iso(addDays(new Date(), -1)), to: iso(addDays(new Date(), 7)) });
      if (!Array.isArray(data?.items)) throw new Error(data?.error || 'Your shifts could not be loaded.');
      return data;
    },
  });
  const act = async (action, shiftId) => {
    setBusy(true); setError('');
    try {
      const { data } = await base44.functions.invoke('employeeRoster', { action, shift_id: shiftId });
      if (data?.success !== true) throw new Error(data?.error);
      await query.refetch();
    } catch (failure) {
      setError(failure?.response?.data?.error || failure?.message || 'That was not recorded. Write down the time and call your coordinator.');
    } finally { setBusy(false); }
  };
  const shifts = (query.data?.items || []).filter((s) => s.status !== 'Cancelled' && (s.date >= today || s.status === 'In Progress'));
  const message = query.error?.response?.data?.error || query.error?.message;

  return (
    <section aria-labelledby="my-shifts-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="my-shifts-heading" className="flex items-center gap-2 text-xl font-extrabold text-foreground"><CalendarCheck2 className="h-6 w-6 text-[#5A00D6] dark:text-white" aria-hidden="true" />My shifts</h2>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground" onClick={() => query.refetch()} disabled={query.isFetching}><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh</button>
      </div>
      {error && <p role="alert" className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900">{error}</p>}
      {query.isPending ? <p role="status" className="rounded-3xl border border-border bg-card p-6 text-base">Loading your shifts…</p>
        : query.isError ? <p role="alert" className="rounded-3xl border border-border bg-card p-6 text-base">{message}</p>
          : !shifts.length ? <p className="rounded-3xl border border-border bg-card p-6 text-base">No shifts for the next 7 days. New shifts will show here.</p>
            : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{shifts.map((shift) => <ShiftCard key={shift.id} shift={shift} today={today} busy={busy} onAction={act} />)}</ul>}
      {query.data?.has_more && <Link className="inline-flex min-h-11 items-center font-semibold underline" to="/rostering">See all my shifts</Link>}
    </section>
  );
}

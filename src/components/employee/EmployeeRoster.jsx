import React, { useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { format, addDays } from 'date-fns';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import EmployeeParticipantSelect from '@/components/employee/EmployeeParticipantSelect';
import EmployeeShiftCard from '@/components/employee/EmployeeShiftCard';
import { ATTENDANCE_UNCONFIRMED, ROSTER_UNAVAILABLE, legacyRosterUiScope, sameLegacyRosterScope, legacyRosterActionAllowed, invokeLegacyRoster, requireLegacyRosterPages, legacyAttendanceReadback } from '@/lib/legacyRosterUiSafety';

export default function EmployeeRoster({ embedded = false }) {
  const { user } = useRole();
  const scope = legacyRosterUiScope(user);
  if (!scope) return <p role="alert">Active, approved employee access is required to view your roster.</p>;
  return <ScopedEmployeeRoster key={JSON.stringify(scope)} scope={scope} embedded={embedded} />;
}

function ScopedEmployeeRoster({ embedded, scope }) {
  const [from, setFrom] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [to, setTo] = useState(format(addDays(new Date(), 30), 'yyyy-MM-dd'));
  const [participantId, setParticipantId] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const currentUser = () => getClientTenantContext().user;
  const currentScope = () => sameLegacyRosterScope(scope, legacyRosterUiScope(currentUser()));
  const query = useInfiniteQuery({
    queryKey: ['employee-roster', scope.userId, scope.tenantId, scope.profileId, from, to, participantId], initialPageParam: null, retry: false,
    queryFn: ({ pageParam }) => invokeLegacyRoster(base44, scope, currentUser, 'list', { from, to, participant_id: participantId, cursor: pageParam }),
    getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  let shifts = [], pagesInvalid = false;
  if (query.data) {
    try { shifts = requireLegacyRosterPages(query.data.pages); }
    catch { pagesInvalid = true; }
  }
  const act = async (action, shiftId) => {
    if (lock.current || !currentScope()) return;
    if (query.isError || pagesInvalid || !legacyRosterActionAllowed(shifts.find(s => s.id === shiftId), action)) {
      setError(ATTENDANCE_UNCONFIRMED); return;
    }
    lock.current = true; setBusy(true); setError('');
    try {
      await invokeLegacyRoster(base44, scope, currentUser, action, { shift_id: shiftId });
      const loaded = await query.refetch();
      if (!currentScope()) return;
      if (loaded.isError || !legacyAttendanceReadback(requireLegacyRosterPages(loaded.data?.pages), shiftId, action)) throw new Error(ATTENDANCE_UNCONFIRMED);
    } catch {
      if (currentScope()) setError(ATTENDANCE_UNCONFIRMED);
    } finally {
      lock.current = false; if (currentScope()) setBusy(false);
    }
  };
  return <section className="space-y-4">
    {!embedded && <PageHeader title="My Rostering" subtitle="Only shifts assigned to you, with approved participants." />}
    <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"><label className="text-sm">From<Input disabled={busy} type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="text-sm">To<Input disabled={busy} type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><div className="sm:col-span-2"><EmployeeParticipantSelect value={participantId} onChange={value => { if (!lock.current) setParticipantId(value); }} optional /></div></div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {query.isError || pagesInvalid ? <p role="alert" className="text-destructive">{ROSTER_UNAVAILABLE} <Button variant="outline" onClick={() => query.refetch()}>Retry</Button></p> : query.isPending ? <p role="status">Loading your roster…</p> : !shifts.length ? <p className="text-muted-foreground">{query.hasNextPage ? 'No shifts on this page. Load more to check the remaining shifts.' : 'No shifts assigned to you match these dates and approved participants.'}</p> : shifts.map((shift) => <EmployeeShiftCard key={shift.id} shift={shift} busy={busy} onAction={act} />)}
    {!query.isError && !pagesInvalid && query.hasNextPage && <Button variant="outline" disabled={busy || query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Load more shifts</Button>}
  </section>;
}

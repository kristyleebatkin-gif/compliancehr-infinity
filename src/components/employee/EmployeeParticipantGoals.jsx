import React, { useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { Button } from '@/components/ui/button';
import EmployeeParticipantSelect from '@/components/employee/EmployeeParticipantSelect';
import EmployeeGoalForm from '@/components/employee/EmployeeGoalForm';
import EmployeeGoalNotes from '@/components/employee/EmployeeGoalNotes';
import GoalProgressCard from '@/components/goals/GoalProgressCard';
import { actorScope, confirmEmployeeGoalProgress, readEmployeeGoalList, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';

export default function EmployeeParticipantGoals() {
  const { user } = useRole();
  const [participantId, setParticipantId] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [busy, setBusy] = useState(false);
  const progressLock = useRef(false);
  const uncertainGoals = useRef(new Set());
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const query = useInfiniteQuery({ queryKey: ['employee-participant-goals', user?.id, user?.tenant_id || user?.data?.tenant_id, participantId], enabled: !!participantId && !!participantName && !!actorScope(user), initialPageParam: null,
    queryFn: ({ pageParam }) => readEmployeeGoalList(base44, actorScope(user), participantId, participantName, pageParam),
    getNextPageParam: (page) => page.has_more ? page.next_cursor : undefined,
  });
  const progress = async (goal, value) => {
    if (busy || progressLock.current) return;
    if (uncertainGoals.current.has(goal.id)) { setError(UNCONFIRMED_WRITE); return; }
    setError('');
    progressLock.current = true; setBusy(true);
    let attempted = false;
    try {
      const scope = actorScope(user);
      if (!scope || goal.participant_name !== participantName || !Number.isFinite(value) || value < 0 || value > 100) throw new Error('Check the selected goal and progress.');
      attempted = true;
      await confirmEmployeeGoalProgress(base44, scope, participantId, goal, value);
      const refreshed = await query.refetch();
      if (refreshed.isError) setError('Progress was confirmed; the display could not be refreshed.');
    } catch {
      if (attempted) uncertainGoals.current.add(goal.id);
      setError(attempted ? UNCONFIRMED_WRITE : 'The selected goal or workspace could not be verified.');
    } finally { progressLock.current = false; setBusy(false); }
  };
  const goals = query.data?.pages.flatMap((page) => page.items || []) || [];
  return <section className="space-y-4">
    <fieldset disabled={busy}><EmployeeParticipantSelect value={participantId} onChange={(value, person) => { if (busy) return; setParticipantId(value); setParticipantName(person?.full_name || ''); setAdding(false); setError(''); }} /></fieldset>
    {!participantId ? <p className="text-sm text-muted-foreground">Select any approved participant to view and add goals and progress entries.</p> : <>
      <Button variant="outline" disabled={busy} onClick={() => setAdding(!adding)}>{adding ? 'Close goal form' : 'Add participant goal'}</Button>
      {adding && <EmployeeGoalForm key={participantId} participantId={participantId} participantName={participantName} onBusyChange={setBusy} onSaved={async () => { setAdding(false); const refreshed = await query.refetch(); if (refreshed.isError) setError('Goal record confirmed; the list could not be refreshed.'); }} />}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {query.isPending ? <p role="status">Loading goals…</p> : query.isError ? <p role="alert" className="text-destructive">{query.error.message}<Button variant="outline" onClick={() => query.refetch()}>Retry</Button></p> : !goals.length ? <p className="text-muted-foreground">No goals recorded for this participant.</p> : goals.map((goal) => <GoalProgressCard key={goal.id} g={goal} onProgress={progress} notesContent={<EmployeeGoalNotes goal={goal} participantId={participantId} />} />)}
      {query.hasNextPage && <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Load more goals</Button>}
    </>}
  </section>;
}
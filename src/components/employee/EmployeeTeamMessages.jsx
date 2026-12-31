import React, { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import EmployeeCommunicationList from '@/components/employee/EmployeeCommunicationList';
import { actorScope, requireSameActor, functionData, validatePage, confirmEmployeeTeamMessage, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';
export default function EmployeeTeamMessages({ shoutout = false }) {
  const { user } = useRole();
  const scope = actorScope(user);
  if (!scope) return <p role="alert">Your approved workspace could not be verified.</p>;
  return <ScopedTeamMessages key={JSON.stringify([scope.id, scope.tenantId, scope.role, shoutout])} scope={scope} shoutout={shoutout} />;
}
function ScopedTeamMessages({ scope, shoutout }) {
  const client = useQueryClient();
  const [staffId, setStaffId] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [locked, setLocked] = useState(false);
  const inFlight = useRef(false);
  const uncertain = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const query = useInfiniteQuery({
    queryKey: ['employee-team-directory', scope.id, scope.tenantId, scope.role], enabled: shoutout, initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      await requireSameActor(base44, scope);
      const page = validatePage(functionData(await base44.functions.invoke('employeeCommunications', { action: 'team', cursor: pageParam })));
      if (page.items.some(person => typeof person.full_name !== 'string' || !person.full_name.trim() || (person.tenant_id && person.tenant_id !== scope.tenantId))) throw new Error('Team directory could not be verified.');
      await requireSameActor(base44, scope);
      return page;
    }, getNextPageParam: page => page.has_more ? page.next_cursor : undefined,
  });
  const post = async (event) => {
    event.preventDefault();
    if (inFlight.current || uncertain.current || !text.trim()) return;
    const matches = shoutout ? (query.data?.pages.flatMap(page => page.items).filter(person => person.id === staffId) || []) : [];
    if (shoutout && matches.length !== 1) { setError('Select a verified teammate.'); return; }
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    let attempted = false;
    try {
      await requireSameActor(base44, scope);
      if (!mounted.current) return;
      attempted = true;
      await confirmEmployeeTeamMessage(base44, scope, { body: text, staffId: shoutout ? staffId : '', staffName: matches[0]?.full_name });
      if (!mounted.current) return;
      setText(''); setStaffId('');
      setNotice('Post saved and checked in your sent records.' + (shoutout ? ' Teammate association is name-based; individual receipt is not verified.' : ''));
      try { await client.invalidateQueries({ queryKey: ['employee-communications'] }); }
      catch { if (mounted.current) setNotice(current => current + ' The list could not be refreshed.'); }
    } catch {
      if (attempted) { uncertain.current = true; if (mounted.current) setLocked(true); }
      if (mounted.current) setError(attempted ? UNCONFIRMED_WRITE + ' Automatic retry is disabled in this form.' : 'Workspace could not be verified.');
    } finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };
  return <section className="space-y-4"><form onSubmit={post} className="space-y-3 rounded-xl border border-border bg-card p-4">
    <h3 className="text-sm font-semibold">{shoutout ? 'Recognise a teammate' : 'Team banter'}</h3>
    {shoutout && <><label className="block text-sm">Teammate<select required disabled={busy || locked} value={staffId} onChange={(event) => setStaffId(event.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3"><option value="">{query.isPending ? 'Loading teammates…' : 'Select teammate'}</option>{query.data?.pages.flatMap((page) => page.items).map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}</select></label>{query.isError && <p role="alert" className="text-sm text-destructive">{query.error.message}<Button type="button" variant="outline" onClick={() => query.refetch()}>Retry</Button></p>}{query.hasNextPage && <Button type="button" variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Load more teammates</Button>}</>}
    <Textarea aria-label={shoutout ? 'Shoutout message' : 'Team message'} required disabled={busy || locked} maxLength={10000} value={text} onChange={(event) => setText(event.target.value)} />
    {notice && <p role="status" className="text-sm">{notice}</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" variant="outline" disabled={busy || locked || !text.trim() || (shoutout && !staffId)}>{busy ? 'Posting…' : 'Post'}</Button>
  </form><EmployeeCommunicationList view={shoutout ? 'shoutouts' : 'banter'} /></section>;
}

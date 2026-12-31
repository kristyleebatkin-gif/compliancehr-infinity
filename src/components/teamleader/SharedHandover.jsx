import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { todayIso } from '@/components/today/useTodayData';
import { actorScope, sameActor, readLegacyHandoverList, confirmLegacyHandover, UNCONFIRMED_WRITE, createHandoverWriteGate } from '@/lib/workflowUiReceipts';

export default function SharedHandover(props) {
  const scope=actorScope(props.user);
  if(!scope)return null;
  return <ScopedSharedHandover key={JSON.stringify(scope)} {...props} scope={scope}/>;
}
function ScopedSharedHandover({ user, fixedDay, draft, onSent, scope }) {
  const [day, setDay] = useState(todayIso);
  const [recipientId, setRecipientId] = useState('');
  const [note, setNote] = useState('');
  const tenant = scope?.tenantId;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const gate=useRef(null);
  if(!gate.current)gate.current=createHandoverWriteGate();
  const [needsReview,setNeedsReview]=useState(false);
  const date = fixedDay || day;
  const queryClient = useQueryClient();
  const queryKey = ['shared-handover', user?.id, tenant, date, user?.role];
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey, queryFn: () => readLegacyHandoverList(base44, scope, date), enabled: Boolean(scope && date),
  });
  const mutation = useMutation({
    retry: false,
    mutationFn: ({ action, fields, targetDate, submittedScope }) => confirmLegacyHandover(base44, submittedScope, targetDate, action, fields),
    onSuccess: (_, { action, fields, targetDate, submittedScope }) => {
      if (!mounted.current || !sameActor(submittedScope, currentScope.current)) return;
      if (action === 'send') {
        if (onSent) onSent(fields.note);
        else setNote(current => current === fields.note ? '' : current);
        setRecipientId(current => current === fields.recipientId ? '' : current);
      }
      return queryClient.invalidateQueries({ queryKey: ['shared-handover', submittedScope.id, submittedScope.tenantId, targetDate] });
    },
    onError:()=>{gate.current.settle(true);if(mounted.current)setNeedsReview(true);},
    onSettled:()=>gate.current.settle(false),
  });
  const body = draft ?? note;
  const sameMutationScope = sameActor(mutation.variables?.submittedScope, scope) && mutation.variables?.targetDate === date;
  const listReady=Boolean(data&&!isPending&&!isError&&!isFetching);
  const writeDisabled=!listReady||mutation.isPending||needsReview||gate.current.blocked();
  const begin=(action,fields)=>{
    const latest=queryClient.getQueryState(queryKey);
    if(!listReady||latest?.status!=='success'||latest.fetchStatus!=='idle'||latest.data!==data||mutation.isPending||!scope||data.actorId!==scope.id)return;
    if(action==='send'&&(!data.recipients.some(r=>r.id===fields.recipientId)||!fields.note.trim()||fields.note.trim().length>3000))return;
    if(!gate.current.begin())return;
    mutation.mutate({action,fields,targetDate:date,submittedScope:scope});
  };
  const refresh = async () => { await refetch(); };
  return (
    <section aria-label="Shared handovers" className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Shared handovers</h2>
        <button type="button" className="text-sm underline" disabled={!date || isPending || isFetching} onClick={refresh}>Refresh</button>
      </div>
      {!fixedDay && <label className="grid gap-1 text-sm">Handover date
        <input type="date" value={day} disabled={mutation.isPending} onChange={e => setDay(e.target.value || todayIso())} className="rounded border border-border bg-background p-2" />
      </label>}
      {isPending && <p role="status" className="text-sm">Loading handovers…</p>}
      {isError && <div role="alert" className="text-sm">
        Could not load handovers. <button type="button" className="underline" onClick={refresh}>Try again</button>
      </div>}
      {data && <>
        {!data.items.length && <p className="text-sm text-muted-foreground">No handovers returned for this date.</p>}
        <ul className="space-y-2">
          {data.items.map(item => {
            const incoming = item.recipient_id === data.actorId;
            return <li key={item.id} className="space-y-1 rounded border border-border p-3 text-sm">
              <p className="font-medium">{incoming ? `From ${item.sender_name || 'Team member'}` : `To ${item.recipient_name || 'Team member'}`}</p>
              <p className="whitespace-pre-wrap break-words">{item.body}</p>
              {item.acknowledged_at ? <p>Acknowledged</p> : incoming
                ? <button type="button" disabled={writeDisabled} className="underline" onClick={() => begin('acknowledge',{ id: item.id, expected: { id:item.id, handover_date:item.handover_date, body:item.body, sender_id:item.sender_id, recipient_id:item.recipient_id } })}>Acknowledge handover</button>
                : <p>Awaiting acknowledgement</p>}
            </li>;
          })}
        </ul>
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          begin('send',{note:body,recipientId});
        }}>
          {draft === undefined && <label className="grid gap-1 text-sm">Handover note
            <textarea rows={3} maxLength={3000} value={note} disabled={mutation.isPending || needsReview} onChange={e => setNote(e.target.value)} className="rounded border border-border bg-background p-2" />
          </label>}
          <h3 className="text-sm font-semibold">Handover setup</h3>
          <label className="grid gap-1 text-sm">Send to
            <select value={recipientId} disabled={mutation.isPending || needsReview} onChange={e => setRecipientId(e.target.value)} className="rounded border border-border bg-background p-2">
              <option value="">Choose a handover recipient</option>
              {data.recipients.map(r => <option key={r.id} value={r.id}>{r.name} · {r.role}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!body.trim() || body.trim().length > 3000 || !recipientId || writeDisabled} className="rounded border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">{draft === undefined ? 'Send handover' : 'Share draft as handover'}</button>
        </form>
      </>}
      {needsReview && <p role="alert" className="text-sm">{UNCONFIRMED_WRITE} All send and acknowledgement actions remain locked in this open workspace, including after date changes or refresh. Independently reconcile the record before reopening to make changes.</p>}
      {sameMutationScope && mutation.isSuccess && !needsReview && <p role="status" className="text-sm">{mutation.variables.action === 'send' ? 'Handover recorded for the recipient; delivery is not confirmed.' : 'Handover acknowledgement record confirmed.'}</p>}
    </section>
  );
}

import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { todayIso } from '@/components/today/useTodayData';
import { actorScope, sameActor, readLegacyHandoverList, confirmLegacyHandover, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';

export default function SharedHandover({ user, fixedDay, draft, onSent }) {
  const [day, setDay] = useState(todayIso);
  const [recipientId, setRecipientId] = useState('');
  const [note, setNote] = useState('');
  const scope = actorScope(user);
  const tenant = scope?.tenantId;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const date = fixedDay || day;
  const queryClient = useQueryClient();
  const queryKey = ['shared-handover', user?.id, tenant, date, user?.role];
  const { data, isPending, isError, refetch } = useQuery({
    queryKey, queryFn: () => readLegacyHandoverList(base44, scope, date), enabled: Boolean(scope && date),
  });
  const mutation = useMutation({
    retry: false,
    mutationFn: ({ action, fields, targetDate, submittedScope }) => confirmLegacyHandover(base44, submittedScope, targetDate, action, fields),
    onSuccess: (_, { action, fields, targetDate, submittedScope }) => {
      if (!sameActor(submittedScope, currentScope.current)) return;
      if (action === 'send') {
        if (onSent) onSent(fields.note);
        else setNote(current => current === fields.note ? '' : current);
        setRecipientId(current => current === fields.recipientId ? '' : current);
      }
      queryClient.invalidateQueries({ queryKey: ['shared-handover', submittedScope.id, submittedScope.tenantId, targetDate] });
    },
  });
  if (!tenant || !user?.id) return null;
  const body = draft ?? note;
  const sameMutationScope = sameActor(mutation.variables?.submittedScope, scope) && mutation.variables?.targetDate === date;
  const needsReview = sameMutationScope && mutation.isError;
  const refresh = async () => { const result = await refetch(); if (!result.isError && needsReview) mutation.reset(); };
  return (
    <section aria-label="Shared handovers" className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Shared handovers</h2>
        <button type="button" className="text-sm underline" disabled={!date || isPending} onClick={refresh}>Refresh</button>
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
                ? <button type="button" disabled={mutation.isPending || needsReview} className="underline" onClick={() => mutation.mutate({ action: 'acknowledge', fields: { id: item.id }, targetDate: date, submittedScope: scope })}>Acknowledge handover</button>
                : <p>Awaiting acknowledgement</p>}
            </li>;
          })}
        </ul>
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          if (!needsReview && !mutation.isPending) mutation.mutate({ action: 'send', fields: { note: body, recipientId }, targetDate: date, submittedScope: scope });
        }}>
          {draft === undefined && <label className="grid gap-1 text-sm">Handover note
            <textarea rows={3} maxLength={3000} value={note} disabled={mutation.isPending} onChange={e => setNote(e.target.value)} className="rounded border border-border bg-background p-2" />
          </label>}
          <h3 className="text-sm font-semibold">Handover setup</h3>
          <label className="grid gap-1 text-sm">Send to
            <select value={recipientId} disabled={mutation.isPending} onChange={e => setRecipientId(e.target.value)} className="rounded border border-border bg-background p-2">
              <option value="">Choose a handover recipient</option>
              {data.recipients.map(r => <option key={r.id} value={r.id}>{r.name} · {r.role}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!body.trim() || body.trim().length > 3000 || !recipientId || mutation.isPending || needsReview} className="rounded border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">{draft === undefined ? 'Send handover' : 'Share draft as handover'}</button>
        </form>
      </>}
      {needsReview && <p role="alert" className="text-sm">{UNCONFIRMED_WRITE} Refresh the list and check the record before repeating the action.</p>}
      {sameMutationScope && mutation.isSuccess && <p role="status" className="text-sm">{mutation.variables.action === 'send' ? 'Handover recorded for the recipient; delivery is not confirmed.' : 'Handover acknowledgement record confirmed.'}</p>}
    </section>
  );
}

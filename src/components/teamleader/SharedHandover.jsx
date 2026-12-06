import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { todayIso } from '@/components/today/useTodayData';

async function request(tenant, action, fields) {
  const { data } = await base44.functions.invoke('teamLeaderHandover', { tenant_id: tenant, action, ...fields });
  if (!data || data.error) throw new Error(data?.error || 'Handover is unavailable.');
  return data;
}

export default function SharedHandover({ user, fixedDay, draft, onSent }) {
  const [day, setDay] = useState(todayIso);
  const [recipientId, setRecipientId] = useState('');
  const [note, setNote] = useState('');
  const tenant = user?.tenant_id || user?.data?.tenant_id;
  const date = fixedDay || day;
  const queryClient = useQueryClient();
  const queryKey = ['shared-handover', user?.id, tenant, date];
  const { data, isPending, isError, refetch } = useQuery({
    queryKey, queryFn: () => request(tenant, 'list', { day: date }), enabled: Boolean(tenant && date && user?.id),
  });
  const mutation = useMutation({
    mutationFn: ({ action, fields, targetDate }) => request(tenant, action, { ...fields, day: targetDate }),
    onSuccess: (_, { action, fields, targetDate }) => {
      if (action === 'send') {
        if (onSent) onSent(fields.note);
        else setNote('');
        setRecipientId('');
      }
      queryClient.invalidateQueries({ queryKey: ['shared-handover', user?.id, tenant, targetDate] });
    },
  });
  if (!tenant || !user?.id) return null;
  const body = draft ?? note;
  return (
    <section aria-label="Shared handovers" className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Shared handovers</h2>
        <button type="button" className="text-sm underline" disabled={!date || isPending} onClick={() => refetch()}>Refresh</button>
      </div>
      {!fixedDay && <label className="grid gap-1 text-sm">Handover date
        <input type="date" value={day} disabled={mutation.isPending} onChange={e => setDay(e.target.value || todayIso())} className="rounded border border-border bg-background p-2" />
      </label>}
      {isPending && <p role="status" className="text-sm">Loading handovers…</p>}
      {isError && <div role="alert" className="text-sm">
        Could not load handovers. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
      </div>}
      {data && <>
        {!data.items.length && <p className="text-sm text-muted-foreground">No sent or received handovers for this date.</p>}
        <ul className="space-y-2">
          {data.items.map(item => {
            const incoming = item.recipient_id === data.actorId;
            return <li key={item.id} className="space-y-1 rounded border border-border p-3 text-sm">
              <p className="font-medium">{incoming ? `From ${item.sender_name || 'Team member'}` : `To ${item.recipient_name || 'Team member'}`}</p>
              <p className="whitespace-pre-wrap break-words">{item.body}</p>
              {item.acknowledged_at ? <p>Acknowledged</p> : incoming
                ? <button type="button" disabled={mutation.isPending} className="underline" onClick={() => mutation.mutate({ action: 'acknowledge', fields: { id: item.id }, targetDate: date })}>Acknowledge handover</button>
                : <p>Awaiting acknowledgement</p>}
            </li>;
          })}
        </ul>
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault();
          mutation.mutate({ action: 'send', fields: { note: body, recipientId }, targetDate: date });
        }}>
          {draft === undefined && <label className="grid gap-1 text-sm">Handover note
            <textarea rows={3} maxLength={3000} value={note} disabled={mutation.isPending} onChange={e => setNote(e.target.value)} className="rounded border border-border bg-background p-2" />
          </label>}
          <h3 className="text-sm font-semibold">Handover setup</h3>
          <label className="grid gap-1 text-sm">Send to
            <select value={recipientId} disabled={mutation.isPending} onChange={e => setRecipientId(e.target.value)} className="rounded border border-border bg-background p-2">
              <option value="">Choose a team leader or administration colleague</option>
              {data.recipients.map(r => <option key={r.id} value={r.id}>{r.name} · {r.role}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!body.trim() || body.trim().length > 3000 || !recipientId || mutation.isPending} className="rounded border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">{draft === undefined ? 'Send handover' : 'Share draft as handover'}</button>
        </form>
      </>}
      {mutation.isError && <p role="alert" className="text-sm">The handover action could not be confirmed. Refresh before retrying.</p>}
      {mutation.isSuccess && <p role="status" className="text-sm">{mutation.variables.action === 'send' ? 'Handover sent.' : 'Handover acknowledged.'}</p>}
    </section>
  );
}

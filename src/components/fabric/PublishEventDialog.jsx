import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fabricStatusLabel } from '@/lib/automationFabricReceipt';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const sampleFor = (eventType) => {
  if (!eventType) return '{}';
  let fields = [];
  try { fields = JSON.parse(eventType.payload_schema_json || '[]'); } catch { fields = []; }
  const sample = {};
  fields.forEach((field) => {
    sample[field.name] = field.type === 'number' ? 1 : field.type === 'boolean' ? false : field.type === 'object' ? {} : field.type === 'array' ? [] : '';
  });
  return JSON.stringify(sample, null, 2);
};

/** Publishes one event and independently checks the persisted record, not delivery. */
export default function PublishEventDialog({ open, onOpenChange, eventTypes = [], connectors = [], busy, error, onPublish } = {}) {
  const [form, setForm] = useState({});
  const [result, setResult] = useState(null);
  const [parseError, setParseError] = useState('');
  const [locked,setLocked] = useState(false);
  const pending = useRef(false);
  const uncertain = useRef(false);
  const active = eventTypes.filter((row) => row.status === 'Active');
  const selected = active.find((row) => row.id === form.event_type_id) || null;

  useEffect(() => {
    if (!open || uncertain.current || pending.current) return;
    setLocked(false);
    const first = active[0] || null;
    setResult(null);
    setParseError('');
    setForm({
      event_type_id: first?.id || '',
      payload_text: sampleFor(first),
      source_ref: '',
      occurred_at: '',
      connector_id: '',
      max_attempts: 3,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (patch) => { if (!pending.current && !locked) setForm((current) => ({ ...current, ...patch })); };

  const submit = async () => {
    if (pending.current || uncertain.current || locked || busy || !selected) return;
    let payload = {};
    try {
      payload = JSON.parse(form.payload_text || '{}');
      setParseError('');
    } catch {
      setParseError('The payload is not valid JSON. Fix it before publishing.');
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { setParseError('Use a JSON object.'); return; }
    pending.current = true; setLocked(true);
    try {
      const output = await onPublish?.({
      event_type_id: form.event_type_id,
      payload,
      source_ref: form.source_ref,
      occurred_at: form.occurred_at,
      connector_id: form.connector_id,
      max_attempts: Number(form.max_attempts) || 3,
    });
      if (!output?.recordChecked) throw new Error('Unconfirmed');
      setResult(output);
    } catch {
      uncertain.current = true;
      setResult({recordChecked:false});
    } finally { pending.current = false; }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending.current) onOpenChange?.(next); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Publish an event</DialogTitle>
          <DialogDescription>
            The service checks and redacts the payload and attempts to route it. A checked event record is not proof of external delivery.
          </DialogDescription>
        </DialogHeader>

        {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>}
        {parseError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{parseError}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="fabric-pub-event">Event</Label>
            <Select
              disabled={busy || locked}
              value={form.event_type_id || ''}
              onValueChange={(event_type_id) => {
                const next = active.find((row) => row.id === event_type_id);
                set({ event_type_id, payload_text: sampleFor(next) });
              }}
            >
              <SelectTrigger id="fabric-pub-event"><SelectValue placeholder="Choose an event" /></SelectTrigger>
              <SelectContent>
                {active.map((row) => <SelectItem key={row.id} value={row.id}>{row.name} · {row.event_key}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="fabric-pub-source">Source record</Label>
            <Input
              disabled={busy || locked}
              id="fabric-pub-source"
              value={form.source_ref || ''}
              placeholder="Incident INC-00042"
              onChange={(event) => set({ source_ref: event.target.value })}
            />
            <p className="mt-1 text-[11px] text-[#0A2B6D]/60">Use a meaningful source reference and occurrence time. A repeated key does not prove identical payload or exactly-once routing.</p>
          </div>
          <div>
            <Label htmlFor="fabric-pub-connector">Connector (optional)</Label>
            <Select disabled={busy || locked} value={form.connector_id || 'none'} onValueChange={(value) => set({ connector_id: value === 'none' ? '' : value })}>
              <SelectTrigger id="fabric-pub-connector"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No connector</SelectItem>
                {connectors.filter((row) => row.status === 'Active').map((row) => (
                  <SelectItem key={row.id} value={row.id}>{row.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="fabric-pub-occurred">Occurred at (optional)</Label>
            <Input
              disabled={busy || locked}
              id="fabric-pub-occurred"
              type="datetime-local"
              value={form.occurred_at || ''}
              onChange={(event) => set({ occurred_at: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="fabric-pub-payload">Payload (JSON)</Label>
            <Textarea
              disabled={busy || locked}
              id="fabric-pub-payload"
              rows={8}
              className="font-mono text-xs"
              value={form.payload_text || ''}
              onChange={(event) => set({ payload_text: event.target.value })}
            />
            <p className="mt-1 text-[11px] text-[#0A2B6D]/60">
              {selected ? `${selected.field_count} declared fields, sensitivity ${selected.sensitivity}.` : 'Choose an event to see its contract.'}
            </p>
          </div>
        </div>

        {result && (
          <div role={result.recordChecked ? 'status' : 'alert'} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p className="flex items-center gap-1.5 font-bold">
              {result.recordChecked ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {result.recordChecked ? (result.duplicate ? 'Existing event key checked' : 'Event record checked') + ' · ' + fabricStatusLabel(result.status) : 'Event outcome unconfirmed'}
            </p>
            {result.recordChecked ? <>
              <p className="mt-1">{result.messageRef} · trace {result.traceId}</p>
              <p className="mt-1">{result.duplicate ? 'An existing record was found. Original payload equivalence and duplicate prevention are not verified.' : 'The stored event identity was independently checked. External delivery is not verified.'}</p>
              <p className="mt-1">{result.attemptEvidence === 'internal-attempt-recorded' ? 'Matching internal attempt recorded; not a recipient receipt.' : result.attemptEvidence === 'no-attempt-recorded' ? 'No attempt recorded yet.' : 'Attempt history requires reconciliation.'}</p>
            </> : <p className="mt-1">The action may have been recorded or routed. Your draft is retained while this workspace remains open. Check the event history and reconcile before retrying. This form will not submit it again automatically.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={() => { if (!pending.current) onOpenChange?.(false); }}>Close</Button>
          <Button onClick={submit} disabled={busy || locked || !selected}>{busy ? 'Publishing…' : 'Publish event'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { format, subDays } from 'date-fns';
import { CalendarCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchAllRecords } from '@/lib/csvExport';
import { invoicedShiftIds, linesFromShifts } from '@/lib/invoiceFromShifts';

/** Fills the draft with a participant's delivered, approved and evidenced shifts. The person still reviews and saves. */
export default function AddDeliveredShifts({ participantId, currentLines, onAdd }) {
  const [from, setFrom] = useState(format(subDays(new Date(), 14), 'yyyy-MM-dd'));
  const [to, setTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const add = async () => {
    setBusy(true); setError(''); setResult(null);
    try {
      if (!from || !to || to < from) throw new Error('Choose a start date that is before the end date.');
      const [shifts, board, invoices] = await Promise.all([
        fetchAllRecords(base44.entities.Shift, { participant_id: participantId, date: { $gte: from, $lte: to } }, 'date'),
        base44.functions.invoke('connectedJourneyGate', { action: 'assess', journey: 'b', from, to }),
        fetchAllRecords(base44.entities.Invoice, { participant_id: participantId }),
      ]);
      if (!board?.data?.ok || !Array.isArray(board.data.rows)) throw new Error(board?.data?.error || 'The billing check did not finish. Try again.');
      const existing = invoicedShiftIds(invoices);
      for (const line of currentLines) if (line.shift_id) existing.add(line.shift_id);
      const next = linesFromShifts({ shifts, rows: board.data.rows, participantId, existing });
      if (next.lines.length) onAdd(next.lines);
      setResult(next);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'The shifts could not be loaded. Try again.');
    } finally { setBusy(false); }
  };

  return (
    <section className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold"><CalendarCheck className="h-4 w-4 text-primary" />Add delivered shifts</div>
      <p className="mt-1 text-sm text-muted-foreground">Fills the lines for you from shifts that are finished, approved and have a linked service note. Check the support item and agreed rate on each line before you save.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input aria-label="Shifts from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        <span className="text-sm">to</span>
        <Input aria-label="Shifts to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        <Button onClick={add} disabled={!participantId || busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Add shifts</Button>
        {!participantId && <span className="text-xs text-muted-foreground">Choose a participant first.</span>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {result && (
        <div role="status" className="mt-2 text-sm">
          <p className="font-medium">{result.lines.length ? `${result.lines.length} shift${result.lines.length === 1 ? '' : 's'} added.` : 'No shifts ready to add for these dates.'}{result.lines.some((l) => !l.unit_price || !l.code) ? ' Some lines still need a support item or rate.' : ''}</p>
          {result.skipped.length > 0 && <ul className="mt-1 list-disc pl-5 text-muted-foreground">{result.skipped.map((s) => <li key={s.shift_id}>{s.date}: {s.reason}</li>)}</ul>}
        </div>
      )}
    </section>
  );
}

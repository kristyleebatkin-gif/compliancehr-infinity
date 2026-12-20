import React, { useState, useEffect, useCallback } from 'react';
import { workforce } from '@/lib/workforceClient';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarOff } from 'lucide-react';
import { format } from 'date-fns';
import { statusTone } from '@/lib/statusStyles';

// Admin-only feed of approved and pending leave so rostering can plan
// coverage around time off.
export default function RosterLeaveFeed() {
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const page = await workforce('listLeave');
      if (!Array.isArray(page.items)) throw new Error('Leave coverage feed unavailable.');
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      setRows(page.items.filter(r => ['Pending', 'Approved'].includes(r.status) && r.end_date >= today).sort((a,b) => String(a.start_date).localeCompare(String(b.start_date))));
      setError('');
    } catch (e) { setRows([]); setError(e.response?.data?.error || e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="gradient-brand flex h-7 w-7 items-center justify-center rounded-lg text-white"><CalendarOff className="h-4 w-4" /></span>
          <p className="text-sm font-bold">Leave &amp; unavailability</p>
          <Badge variant="secondary" className="tabular-nums">{loading || error ? "—" : rows.length}</Badge>
        </div>
        {loading ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Loading leave…</p>
        ) : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm text-amber-800">{error}<button className="rounded-md border px-3 py-2" onClick={load}>Retry</button></div> : rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No pending or approved leave. Leave requests raised in HR Hub appear here automatically.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">From</th><th className="py-2 pr-3">To</th><th className="py-2 pr-3">Calendar days</th><th className="py-2 pr-3">Proposed coverage</th><th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-3 font-medium">{r.staff_name || '—'}</td>
                    
                    <td className="py-2 pr-3 tabular-nums">{r.start_date ? format(new Date(r.start_date), 'd MMM yyyy') : '—'}</td>
                    <td className="py-2 pr-3 tabular-nums">{r.end_date ? format(new Date(r.end_date), 'd MMM yyyy') : '—'}</td>
                    <td className="py-2 pr-3 tabular-nums">{r.days ?? '—'}</td>
                    <td className="py-2 pr-3">{r.coverage_arranged || '—'}</td>
                    <td className="py-2"><Badge className={statusTone(r.status)}>{r.status || 'Unknown'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
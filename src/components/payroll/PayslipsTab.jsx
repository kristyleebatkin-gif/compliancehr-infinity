import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { money, startOfWeek } from '@/components/payroll/payrollShared';

const STATUS_TONE = { Draft: 'bg-warning/15 text-warning border-transparent', Sent: 'bg-teal/15 text-teal border-transparent', Paid: 'bg-safe/15 text-safe border-transparent', Cancelled: 'bg-muted text-muted-foreground border-transparent' };

export default function PayslipsTab() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 6);
    return d.toISOString().slice(0, 10);
  }, [weekStart]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const slips = await base44.entities.Payslip.filter({ pay_period_start: weekStart }, { sort: 'employee_name', limit: 200 });
      setPayslips(slips.items || []);
    } catch { setLoadError(true); } finally { setLoading(false); }
  }, [weekStart, weekEnd]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>Pay week starting</Label><Input aria-label="Pay week starting" type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} /></div>
      </div>
      <Card className="border-warning/30"><CardContent className="p-4">
        <p className="font-semibold text-sm">Historical payroll records</p>
        <p className="mt-1 text-sm text-muted-foreground">Roster estimates are not validated payslips. Generation, emailing and payment actions are paused pending verified payroll data and independent approval.</p>
      </CardContent></Card>
      {loading ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading payslips...</CardContent></Card>
      ) : loadError ? <Card><CardContent className="p-6 text-sm">Unable to load payslips. <Button variant="outline" onClick={load}>Retry</Button></CardContent></Card> : payslips.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No payslips generated for this week yet.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {payslips.map((p) => (
            <Card key={p.id}><CardContent className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{p.employee_name}</p>
                  <p className="text-xs text-muted-foreground">{p.pay_period_start} to {p.pay_period_end} · {p.hours_worked} hrs · {p.shifts_count} shifts</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={STATUS_TONE[p.status] || 'bg-muted text-muted-foreground border-transparent'}>{p.status}</Badge>
                  <span className="text-sm font-bold">{money(p.net)} net</span>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>Gross {money(p.gross)}</span>
                <span>PAYG (est.) {money(p.payg_tax)}</span>
                <span>Super {money(p.superannuation)}</span>
                {p.deductions ? <span>Deductions {money(p.deductions)}</span> : null}
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
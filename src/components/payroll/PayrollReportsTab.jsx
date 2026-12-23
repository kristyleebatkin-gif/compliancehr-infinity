import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '@/lib/useRole';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FileText, Download } from 'lucide-react';
import { downloadCsv } from '@/lib/csvExport';
import { money } from '@/components/payroll/payrollShared';

const fyRange = () => {
  const now = new Date();
  const year = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return [`${year}-07-01`, `${year + 1}-06-30`];
};

// Payroll reports plus compliance exports for ATO, WorkCover QLD and QLeave.
export default function PayrollReportsTab() {
  const [fy] = useState(fyRange);
  const [from, setFrom] = useState(fy[0]);
  const [to, setTo] = useState(fy[1]);
  const { user } = useRole();
  const tenant = user?.tenant_id || user?.data?.tenant_id;
  const validDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const ready = Boolean(user?.id && tenant && validDate(from) && validDate(to) && from<=to);
  const query = useQuery({
    queryKey: ['historical-payroll-report',user?.id,tenant,from,to],
    enabled: ready,
    queryFn: async () => {
      const result = await readDashboardCollection(options => base44.entities.Payslip.filter(
        {tenant_id:tenant,pay_period_end:{$gte:from,$lte:to}}, {...options,sort:'pay_period_start'}
      ));
      if(result.error || result.items.some(p=>p.tenant_id!==tenant)) throw new Error('Complete historical report unavailable.');
      return result.items;
    },
    placeholderData: undefined,
  });
  const loading = ready && (query.isPending || query.isFetching);
  const payslips = ready && query.isSuccess && !query.isFetching ? query.data : [];
  const totals = useMemo(() => ['gross', 'payg_tax', 'superannuation', 'net'].map((k) => ({
    key: k, value: payslips.reduce((t, p) => t + Number(p[k] || 0), 0),
  })), [payslips]);
  const label = { gross: 'Gross', payg_tax: 'PAYG tax', superannuation: 'Superannuation', net: 'Recorded net' };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5"><Label>From</Label><Input aria-label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label>To</Label><Input aria-label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>

      <Card className="border-warning/30"><CardContent className="p-4 text-sm"><p className="font-semibold">Historical payroll records — not regulator lodgement files</p><p className="text-muted-foreground">These totals reflect saved records across statuses, not confirmed payments. Official certificates and regulator exports require verified identity, award, payment and file-format reconciliation; use the authorised payroll system.</p></CardContent></Card>
      {ready && query.isSuccess && !query.isFetching && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {totals.map((t) => (
          <Card key={t.key}><CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label[t.key]}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight">{money(t.value)}</p>
          </CardContent></Card>
        ))}
      </div>}

      {!ready ? <p role="alert" className="text-sm">Select a valid date range and an authorised business workspace.</p> : query.isError ? <Card><CardContent className="p-4 text-sm" role="alert">Unable to verify complete records. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></CardContent></Card> : loading ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading payroll reports...</CardContent></Card>
      ) : payslips.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No payslips in the selected period yet.</CardContent></Card>
      ) : (
        <>
          <Card><CardContent className="p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground/50"><FileText className="h-3.5 w-3.5" />Standard payroll reports</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => downloadCsv(`historical-payroll-${from}-to-${to}.csv`, [
                { label: 'Employee', key: 'employee_name' }, { label: 'Period', key: 'period' }, { label: 'Hours', key: 'hours_worked' },
                { label: 'Gross', key: 'gross' }, { label: 'PAYG', key: 'payg_tax' }, { label: 'Super', key: 'superannuation' },
                { label: 'Net', key: 'net' }, { label: 'Status', key: 'status' },
              ], payslips.map((p) => ({ ...p, period: `${p.pay_period_start} to ${p.pay_period_end}` })))}>
                <Download className="h-3.5 w-3.5" />Historical payroll CSV
              </Button>
            </div>
          </CardContent></Card>

          <Card><CardContent className="p-4">
            <p className="font-semibold text-sm">Official exports pending verification</p>
            <p className="text-sm text-muted-foreground">Group certificates, ATO, WorkCover and QLeave files are not generated from unverified historical records. Internal historical CSV remains available for reconciliation.</p>
          </CardContent></Card>
        </>
      )}
    </div>
  );
}
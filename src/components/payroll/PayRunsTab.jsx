import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRole } from '@/lib/useRole';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Landmark, ExternalLink } from 'lucide-react';
import { downloadCsv } from '@/lib/csvExport';
import { money } from '@/components/payroll/payrollShared';

const STATUS_TONE = { Draft: 'bg-warning/15 text-warning border-transparent', 'Sent to bank': 'bg-teal/15 text-teal border-transparent', Paid: 'bg-safe/15 text-safe border-transparent', Cancelled: 'bg-muted text-muted-foreground border-transparent' };

// Banks that accept ABA payroll files, with their online-banking login pages.
const BANKS = [
  { name: 'CommBank', login: 'https://www.commbank.com.au/digital-banking/' },
  { name: 'Westpac', login: 'https://online.westpac.com.au/esis/login' },
  { name: 'NAB', login: 'https://ib.nab.com.au/' },
  { name: 'ANZ', login: 'https://www.anz.com.au/login' },
  { name: 'Suncorp', login: 'https://internetbanking.suncorp.com.au/' },
  { name: 'Bank of Queensland', login: 'https://ib.boq.com.au/' },
  { name: 'Macquarie', login: 'https://online.macquarie.com.au/' },
  { name: 'ING', login: 'https://secure.ing.com.au/' },
  { name: 'Other bank', login: '' },
];

export default function PayRunsTab() {
  const [bank, setBank] = useState('');
  const bankLogin = BANKS.find((b) => b.name === bank)?.login || '';
  const {user}=useRole();
  const tenant=user?.tenant_id || user?.data?.tenant_id;
  const ready=Boolean(user?.id && tenant);
  const query=useQuery({
    queryKey:['historical-pay-runs',user?.id,tenant],enabled:ready,
    queryFn:async()=>{
      const read=(name,sort)=>readDashboardCollection(options=>base44.entities[name].filter({tenant_id:tenant},{...options,sort}));
      const [r,p]=await Promise.all([read('PayRun','-run_date'),read('Payslip','-pay_period_end')]);
      if([r,p].some(x=>x.error || x.items.some(item=>item.tenant_id!==tenant)))throw new Error('Complete historical payroll register unavailable.');
      return {runs:r.items,payslips:p.items};
    },placeholderData:undefined,
  });
  const complete=ready && query.isSuccess && !query.isFetching;
  const runs=complete?query.data.runs:[];
  const payslips=complete?query.data.payslips:[];
  const loading=ready && (query.isPending || query.isFetching);
  const loadError=query.isError;
  const load=()=>query.refetch();

  return (
    <div className="space-y-3">
      <Card><CardContent className="p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/50">Bank &amp; government logins</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1.5">
            <Label>Bank portal</Label>
            <Select value={bank} onValueChange={setBank}>
              <SelectTrigger aria-label="Bank portal" className="w-56"><SelectValue placeholder="Select your bank" /></SelectTrigger>
              <SelectContent>
                {BANKS.map((b) => <SelectItem key={b.name} value={b.name}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {bankLogin && (
            <a href={bankLogin} target="_blank" rel="noreferrer">
              <Button variant="outline"><ExternalLink className="h-4 w-4" />{bank} online login</Button>
            </a>
          )}
          <a href="https://onlineservices.ato.gov.au/" target="_blank" rel="noreferrer">
            <Button variant="outline"><ExternalLink className="h-4 w-4" />ATO online services</Button>
          </a>
          <a href="https://online.qleave.qld.gov.au/" target="_blank" rel="noreferrer">
            <Button variant="outline"><ExternalLink className="h-4 w-4" />QLeave login</Button>
          </a>
        </div>
      </CardContent></Card>

      <Card className="border-warning/30"><CardContent className="p-4">
        <p className="font-semibold text-sm">Payroll processing requires verified data</p>
        <p className="mt-1 text-sm text-muted-foreground">Existing runs are available for reference. Automated creation, payment-file export and payment status changes are paused until employee identity, award interpretation, tax calculations and bank reconciliation are independently verified. Use the authorised payroll system for processing.</p>
      </CardContent></Card>

      {!ready ? <Card><CardContent className="p-6 text-sm">A verified business workspace is required.</CardContent></Card> : loading ? <Card><CardContent className="p-6 text-sm">Loading historical pay runs…</CardContent></Card> : loadError ? <Card><CardContent className="p-6 text-sm">Unable to load pay runs. <Button variant="outline" onClick={load}>Retry</Button></CardContent></Card> : runs.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No historical pay runs available.</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => {
            const slips = payslips.filter((p) => p.pay_run_id === run.id);
            return (
              <Card key={run.id}><CardContent className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-teal/10 p-2"><Landmark className="h-4 w-4 text-teal" /></div>
                    <div>
                      <p className="font-semibold">Pay run {run.period_start} to {run.period_end}</p>
                      <p className="text-xs text-muted-foreground">{run.employee_count} employees · run {run.run_date}{run.bank_name ? ` · ${run.bank_name}` : ''}{run.bank_reference ? ` · ref ${run.bank_reference}` : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={STATUS_TONE[run.status] || 'bg-muted text-muted-foreground border-transparent'}>{run.status}</Badge>
                    <span className="text-sm font-bold">{money(run.total_net)} net</span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                  <span>Gross {money(run.total_gross)}</span><span>PAYG {money(run.total_payg)}</span><span>Super {money(run.total_super)}</span>
                </div>
                {slips.length > 0 && (
                  <details className="mt-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer font-medium">Show payslips in this run</summary>
                    <div className="mt-1 space-y-0.5">
                      {slips.map((p) => <div key={p.id}>{p.employee_name} · net {money(p.net)} · {p.status}</div>)}
                    </div>
                  </details>
                )}
              </CardContent></Card>
            );
          })}
          <Button variant="outline" disabled={!complete || loading || loadError} onClick={() => complete && downloadCsv('payment-tracking.csv', [
            { label: 'Period start', key: 'period_start' }, { label: 'Period end', key: 'period_end' }, { label: 'Pay date', key: 'pay_date' },
            { label: 'Employees', key: 'employee_count' }, { label: 'Gross', key: 'total_gross' }, { label: 'PAYG', key: 'total_payg' },
            { label: 'Super', key: 'total_super' }, { label: 'Net', key: 'total_net' }, { label: 'Bank reference', key: 'bank_reference' }, { label: 'Status', key: 'status' },
          ], runs)}>Export payment tracking CSV</Button>
        </div>
      )}
    </div>
  );
}
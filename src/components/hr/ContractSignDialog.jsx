import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { base44 } from '@/api/base44Client';
import { readDashboardCollection } from '@/lib/dashboardRecords';

export default function ContractSignDialog({ contract, kind = 'contract', open, onOpenChange, onSigned }) {
  const { toast } = useToast();
  const [docs, setDocs] = useState([]);
  const [documentId, setDocumentId] = useState('');
  const [employeeDate, setEmployeeDate] = useState('');
  const [employerDate, setEmployerDate] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open || !contract?.staff_profile_id) return;
    let active = true;
    setDocs([]); setDocumentId(''); setEmployeeDate(''); setEmployerDate(''); setConfirmed(false); setLoading(true); setError('');
    readDashboardCollection(options => base44.entities.EmployeeDocument.filter({ employee_id: contract.staff_profile_id, status: { $ne: 'Archived' }, document_type: kind === 'contract' ? 'Contract' : 'Other' }, options)).then(({ items, error }) => {
      if (!active) return;
      setDocs(items.filter(d => d.file_uri)); setError(error || ''); setLoading(false);
    });
    return () => { active = false; };
  }, [open, contract?.id, kind]);

  const record = async () => {
    if (!contract?.id || !confirmed || busy) return;
    setBusy(true); setError('');
    try {
      const me = await base44.auth.me();
      const tenant_id = me?.tenant_id || me?.data?.tenant_id;
      if (!tenant_id) throw new Error('Select a business first.');
      const result = await base44.functions.invoke('hrPaperwork', { action: 'recordEvidence', kind, id: contract.id, tenant_id, data: { source_employee_document_id: documentId, confirmed, ...(kind === 'contract' ? { employee_signed_date: employeeDate, employer_signed_date: employerDate } : { acknowledged_date: employeeDate }) } });
      const saved = result.data?.record;
      if (saved?.id !== contract.id || saved.source_employee_document_id !== documentId || (kind === 'contract' ? saved.contract_status !== 'Signed' : saved.status !== 'Acknowledged')) throw new Error(result.data?.error || 'Evidence review not confirmed.');
      toast({ title: 'Evidence review recorded', description: 'Manual review linked to the vault document. No electronic signature generated.' });
      onOpenChange(false); onSigned?.();
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setBusy(false); }
  };
  if (!contract) return null;
  return (
    <Dialog open={open} onOpenChange={next => { if (!busy) onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Record {kind === 'contract' ? 'signed contract' : 'position acknowledgement'} evidence</DialogTitle></DialogHeader>
        <p className="text-sm font-semibold">{contract.employee_name} · {contract.position_title}</p>
        <p className="text-sm text-muted-foreground">Select the actual executed document already filed in the employee's private Document Vault. This records your independent review, not a new signature.</p>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="grid gap-2">
          <Label htmlFor="paperwork-source">Source document *</Label>
          <select id="paperwork-source" value={documentId} onChange={e => setDocumentId(e.target.value)} className="min-h-10 rounded-lg border border-input bg-background px-3 text-sm" disabled={loading}>
            <option value="">{loading ? 'Loading records…' : 'Select reviewed vault file'}</option>
            {docs.map(d => <option key={d.id} value={d.id}>{d.title} · {d.id}</option>)}
          </select>
          {!loading && !docs.length && <p className="text-xs text-muted-foreground">No matching private document is available. File the actual signed or acknowledged copy first.</p>}
          <Label htmlFor="paperwork-employee-date">{kind === 'contract' ? 'Actual employee signature date' : 'Actual acknowledgement date'} *</Label>
          <Input id="paperwork-employee-date" type="date" value={employeeDate} onChange={e => setEmployeeDate(e.target.value)} />
          {kind === 'contract' && <><Label htmlFor="paperwork-employer-date">Actual employer signature date *</Label><Input id="paperwork-employer-date" type="date" value={employerDate} onChange={e => setEmployerDate(e.target.value)} /></>}
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />I reviewed the actual document, confirmed the identity and dates, and am not recording my own signature.</label>
          <Button disabled={busy || !documentId || !employeeDate || (kind === 'contract' && !employerDate) || !confirmed} onClick={record}>{busy ? 'Recording…' : 'Record evidence review'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

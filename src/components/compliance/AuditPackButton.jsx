import React, { useEffect, useRef, useState } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { useRole } from '@/lib/useRole';
import { downloadCsv } from '@/lib/csvExport';
import { auditSummaryScope, auditScopeMatches, collectAuditReviewSummary, AUDIT_REVIEW_LIMITATION } from '@/lib/auditReviewSummary';
import { FileDown, Loader2, Package } from 'lucide-react';

const COLUMNS = [
  { key: 'metric', label: 'Recorded metric' },
  { key: 'count', label: 'Matching record count' },
  { key: 'selection', label: 'Selection' },
  { key: 'generatedAt', label: 'Read started (UTC)' },
  { key: 'limitation', label: 'Scope and limitations' },
];

export default function AuditPackButton({ variant = 'default' }) {
  const { user, can } = useRole();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState('');
  const scope = can('compliance') ? auditSummaryScope(user) : null;
  const latestScope = useRef(scope);
  latestScope.current = scope;
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const generate = async () => {
    if (!scope || busy.current) return;
    busy.current = true;
    setError('');
    setBuilding(true);
    const ensureCurrentScope = () => mounted.current && auditScopeMatches(scope, latestScope.current) &&
      auditScopeMatches(scope, auditSummaryScope(getClientTenantContext().user));
    try {
      const actor = await base44.auth.me();
      if (!auditScopeMatches(scope, auditSummaryScope(actor)) || !ensureCurrentScope()) throw new Error('Review access changed.');
      const now = new Date();
      const rows = await collectAuditReviewSummary(base44.entities, scope, ensureCurrentScope, now);
      const currentActor = await base44.auth.me();
      if (!auditScopeMatches(scope, auditSummaryScope(currentActor)) || !ensureCurrentScope()) throw new Error('Review access changed.');
      downloadCsv('Internal-Compliance-Review-NOT-AUDIT-PACK-' + now.toISOString().slice(0, 10) + '.csv', COLUMNS, rows);
      setOpen(false);
      toast({ title: 'Internal review summary prepared', description: 'Aggregate CSV download requested. This is not a verified audit package.' });
    } catch {
      if (mounted.current) setError('No export was produced: access, register counts or complete data reads could not be confirmed. Refresh, retry, or ask your compliance administrator to reconcile the relevant registers.');
    } finally {
      busy.current = false;
      if (mounted.current) setBuilding(false);
    }
  };

  return <>
    <Button variant={variant} onClick={() => { setError(''); setOpen(true); }}><Package className="mr-2 h-4 w-4" />Internal compliance review</Button>
    <Dialog open={open} onOpenChange={next => { if (!building) setOpen(next); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Internal compliance review summary</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{AUDIT_REVIEW_LIMITATION}</p>
        <p className="text-sm text-muted-foreground">The external evidence pack and individual-record PDF remain paused until consent, completeness, authorisation and evidence release controls are verified.</p>
        {!scope && <p role="alert" className="text-sm font-medium">An active approved provider or compliance administrator account with a verified business context and compliance access is required.</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button onClick={generate} disabled={!scope || building}>
          {building ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
          {building ? 'Checking register coverage…' : 'Download internal summary CSV'}
        </Button>
      </DialogContent>
    </Dialog>
  </>;
}

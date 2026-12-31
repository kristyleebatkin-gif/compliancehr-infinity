import React, { useEffect, useRef, useState } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { useRole } from '@/lib/useRole';
import { auditSummaryScope, auditScopeMatches } from '@/lib/auditReviewSummary';
import { internalNdisAuditManifest, MANIFEST_LIMITATION, MANIFEST_COLUMNS } from '@/lib/ndisAuditManifest';
import { downloadCsv } from '@/lib/csvExport';
import { Download, Loader2, ShieldCheck } from 'lucide-react';

function downloadManifest(manifest) {
  const blob = new Blob([JSON.stringify(manifest,null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'Internal-NDIS-Manifest-NOT-AUDIT-PACK-' + manifest.payload.generatedAt.slice(0,10) + '.json';
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function NdisAuditPack() {
  const { user, can } = useRole();
  const scope = can('compliance') && can('governance') ? auditSummaryScope(user) : null;
  const latest = useRef(scope);
  latest.current = scope;
  const mounted = useRef(false);
  const busy = useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [saved,setSaved] = useState(null);
  const [building,setBuilding] = useState(false);
  const [error,setError] = useState('');
  const manifest = saved && auditScopeMatches(saved.scope,scope) ? saved.manifest : null;

  const execute = async (action) => {
    if (!scope || busy.current) return;
    busy.current=true;setBuilding(true);setError('');
    const current = () => mounted.current && auditScopeMatches(scope,latest.current) &&
      auditScopeMatches(scope,auditSummaryScope(getClientTenantContext().user));
    try {
      const actor=await base44.auth.me();
      if (!current() || !auditScopeMatches(scope,auditSummaryScope(actor))) throw new Error('Review access changed.');
      if (action==='build') {
        setSaved(null);
        const generated=await internalNdisAuditManifest(base44.entities,scope,current);
        const finalActor=await base44.auth.me();
        if (!current() || !auditScopeMatches(scope,auditSummaryScope(finalActor))) throw new Error('Review access changed.');
        setSaved({scope,manifest:generated});
      } else if (manifest && current()) {
        if (action==='json') downloadManifest(manifest);
        if (action==='csv') downloadCsv('Internal-NDIS-Register-Review-NOT-AUDIT-PACK-'+manifest.payload.generatedAt.slice(0,10)+'.csv',MANIFEST_COLUMNS,manifest.payload.registers);
      }
    } catch {
      if (mounted.current) {setSaved(null);setError('Review or download could not be confirmed. Refresh and retry with an approved provider or compliance administrator account.');}
    } finally {busy.current=false;if(mounted.current)setBuilding(false);}
  };
  return <section className="space-y-3">
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" /><h2 className="font-semibold">Internal NDIS evidence register review</h2></div>
      <p className="text-sm text-muted-foreground">{MANIFEST_LIMITATION}</p>
      {!scope && <p role="alert" className="text-sm">Active, approved governance and compliance access within a verified business is required.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={()=>execute('build')} disabled={!scope||building}>{building?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<ShieldCheck className="mr-2 h-4 w-4"/>}Check source registers</Button>
        <Button variant="outline" onClick={()=>execute('json')} disabled={!manifest||building}><Download className="mr-2 h-4 w-4"/>Download checksum manifest</Button>
        <Button variant="outline" onClick={()=>execute('csv')} disabled={!manifest||building}><Download className="mr-2 h-4 w-4"/>Download printable register list (CSV)</Button>
      </div>
    </div>
    {manifest && <div className="rounded-xl border bg-card p-4 space-y-3">
      <p className="text-sm font-medium">{manifest.payload.registers.length} expected source registers · {manifest.payload.missingOrUnverified.length} empty or count-read unavailable</p>
      <p className="text-xs text-muted-foreground">Generated {manifest.payload.generatedAt}. All underlying evidence remains unverified, including registers with positive counts. The SHA-256 checksum verifies the manifest payload, not the underlying records or compliance.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><caption className="sr-only">Scoped NDIS evidence source register coverage</caption><thead><tr className="border-b"><th scope="col" className="p-2">Domain</th><th scope="col" className="p-2">Register</th><th scope="col" className="p-2">Coverage</th><th scope="col" className="p-2">Count</th></tr></thead><tbody>
        {manifest.payload.registers.map(row=><tr key={row.section+'|'+row.category} className="border-b"><td className="p-2">{row.section}</td><td className="p-2">{row.category}</td><td className="p-2">{row.state}</td><td className="p-2">{row.count??'Not verified'}</td></tr>)}
      </tbody></table></div>
    </div>}
  </section>;
}

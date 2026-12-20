import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileSignature, FileText, Download, PenLine } from 'lucide-react';
import { downloadContractPdf, downloadPositionDescriptionPdf } from '@/lib/hrPaperworkPdf';
import { downloadCsv } from '@/lib/csvExport';
import HrPaperworkDialog from '@/components/hr/HrPaperworkDialog';
import ContractSignDialog from '@/components/hr/ContractSignDialog';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import HrStarterTemplates from '@/components/hr/HrStarterTemplates';
import { loadCompanyBranding } from '@/lib/companyBranding';

const fmt = (d) => (d ? String(d).slice(0, 10) : '');

const statusTone = (s) => (['Signed', 'Acknowledged', 'Active'].includes(s) ? 'bg-safe/10 text-safe' : ['Ended', 'Superseded'].includes(s) ? 'bg-muted text-muted-foreground' : 'bg-warning/10 text-warning');

export default function HrPaperworkPanel() {
  const [contracts, setContracts] = useState([]);
  const [pds, setPds] = useState([]);
  const [staff, setStaff] = useState([]);
  const [business, setBusiness] = useState({});
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [documentKind, setDocumentKind] = useState('contract');
  const [signTarget, setSignTarget] = useState(null);
  const [error, setError] = useState('');
  const canReview = ['admin', 'Provider Administrator', 'Human Resources Manager'].includes(user?.role);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const me = await base44.auth.me();
      const tenant = me?.tenant_id || me?.data?.tenant_id;
      if (!tenant) throw new Error('Select a business first.');
      const [c, p, s, b] = await Promise.all([
        readDashboardCollection(options => base44.entities.EmployeeEmploymentContract.filter({ tenant_id: tenant, archived: { $ne: true } }, options)),
        readDashboardCollection(options => base44.entities.EmployeePositionDescription.filter({ tenant_id: tenant, archived: { $ne: true } }, options)),
        readDashboardCollection(options => base44.entities.StaffProfile.filter({ tenant_id: tenant, status: { $ne: 'Inactive' } }, { sort: 'full_name', ...options })),
        base44.entities.BusinessDetails.filter({ tenant_id: tenant }, { limit: 2 }),
      ]);
      if (c.error || p.error || s.error || !Array.isArray(b.items) || b.items.length !== 1 || b.has_more || b.next_cursor) throw new Error('Paperwork, employee directory or business details could not be confirmed.');
      setContracts(c.items); setPds(p.items); setStaff(s.items); setBusiness(b.items[0]); setUser(me);
      await loadCompanyBranding();
    } catch (e) { setError(e.message); setContracts([]); setPds([]); setStaff([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const businessInfo = () => ({
    business_name: business.business_name || 'ComplianceHR',
    abn: business.abn,
    address_line: business.address_line,
    suburb: business.suburb,
    state: business.state,
    postcode: business.postcode,
  });

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}<Button variant="outline" size="sm" onClick={load}>Retry</Button></div>}
      <HrStarterTemplates onPrepare={(kind) => { setDocumentKind(kind); setDialogOpen(true); }} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={loading || !!error} onClick={() => setDialogOpen(true)}><FileSignature className="mr-2 h-4 w-4" />Prepare new document</Button>
        <Button size="sm" variant="outline" disabled={loading || !!error} onClick={() => {
          const rows = [
            ...contracts.map((c) => ({ document_type: 'Employment Contract', employee_name: c.employee_name, position_title: c.position_title, employment_type: c.employment_type, commencement_date: c.commencement_date, status: c.contract_status })),
            ...pds.map((p) => ({ document_type: 'Position Description', employee_name: p.employee_name, position_title: p.position_title, employment_type: p.employment_type, commencement_date: '', status: p.status })),
          ];
          downloadCsv('hr-paperwork-register.csv', [
            { label: 'Document Type', key: 'document_type' }, { label: 'Employee', key: 'employee_name' },
            { label: 'Position', key: 'position_title' }, { label: 'Employment Type', key: 'employment_type' },
            { label: 'Commencement', key: 'commencement_date' }, { label: 'Status', key: 'status' },
          ], rows);
        }}>Export register CSV</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
      ) : error ? null : (
        <>
          <Card>
            <CardContent className="p-0">
              <div className="flex items-center gap-2 border-b px-3 py-2 text-sm">
                <FileSignature className="h-4 w-4 text-brand" />
                <p className="font-semibold">Employment contracts</p>
                <span className="text-xs text-muted-foreground">({contracts.length})</span>
              </div>
              {contracts.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">No contracts prepared yet. Use "Prepare new document" to create the first one.</p>
              ) : (
                <div className="divide-y">
                  {contracts.map((c) => (
                    <div key={c.id} className="module-action-bar flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold">{c.employee_name}</p>
                        <p className="text-xs text-muted-foreground">{c.position_title} - {c.employment_type} - commenced {fmt(c.commencement_date)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${statusTone(c.contract_status)}`}>{c.contract_status}</span>
                        <Button size="sm" variant="outline" onClick={() => downloadContractPdf(c, businessInfo(), user?.full_name)}><Download className="mr-1 h-3.5 w-3.5" />Reference PDF</Button>
                        {canReview && ['Draft', 'Sent'].includes(c.contract_status) && (
                          <Button size="sm" onClick={() => setSignTarget({ record: c, kind: "contract" })}><PenLine className="mr-1 h-3.5 w-3.5" />Record signed evidence</Button>
                        )}
                        {c.source_employee_document_id ? <span className="text-xs text-muted-foreground">Source document linked</span> : c.contract_status === "Signed" && <span className="text-xs text-amber-800">Historical sign-off, evidence unconfirmed</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="flex items-center gap-2 border-b px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-brand" />
                <p className="font-semibold">Position descriptions</p>
                <span className="text-xs text-muted-foreground">({pds.length})</span>
              </div>
              {pds.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">No position descriptions prepared yet.</p>
              ) : (
                <div className="divide-y">
                  {pds.map((p) => (
                    <div key={p.id} className="module-action-bar flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold">{p.employee_name}</p>
                        <p className="text-xs text-muted-foreground">{p.position_title} - {p.employment_type || ''}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${statusTone(p.status)}`}>{p.status}</span>
                        <Button size="sm" variant="outline" onClick={() => downloadPositionDescriptionPdf(p, businessInfo(), user?.full_name)}><Download className="mr-1 h-3.5 w-3.5" />Reference PDF</Button>
                        {canReview && ['Draft', 'Issued'].includes(p.status) && (
                          <Button size="sm" variant="outline" onClick={() => setSignTarget({ record: p, kind: "position" })}><PenLine className="mr-1 h-3.5 w-3.5" />Record acknowledgement evidence</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <ContractSignDialog
        contract={signTarget?.record}
        kind={signTarget?.kind}
        open={!!signTarget}
        onOpenChange={(next) => { if (!next) setSignTarget(null); }}
        onSigned={load}
      />

      <HrPaperworkDialog
        initialKind={documentKind}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        staff={staff}
        business={businessInfo()}
        userName={user?.full_name || ''}
        onSaved={load}
      />
    </div>
  );
}
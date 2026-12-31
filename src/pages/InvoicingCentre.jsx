import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import ModuleShell from '@/components/module/ModuleShell';
import InvoiceNavigation from '@/components/invoicing/InvoiceNavigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { statusTone } from '@/lib/statusStyles';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import InvoiceBuilder from '@/components/invoicing/InvoiceBuilder';
import InvoicePreview from '@/components/invoicing/InvoicePreview';
import InvoiceShiftDrill from '@/components/invoicing/InvoiceShiftDrill';
import InvoiceFileButton from '@/components/invoicing/InvoiceFileButton';
import AgedReceivables from '@/components/invoicing/AgedReceivables';
import BankReconciliation from '@/components/invoicing/BankReconciliation';
import FinanceSummary from '@/components/invoicing/FinanceSummary';
import { downloadInvoicePdf, printInvoicePdf } from '@/lib/invoicePdf';
import { downloadCsv, fetchAllRecords } from '@/lib/csvExport';
import exportProdaClaims from '@/lib/prodaClaimExport';
import BestInClassBenchmarkSuite from '@/components/operations/BestInClassBenchmarkSuite';
import { Plus, FileSpreadsheet, Printer, Send, FileDown } from 'lucide-react';
import { format } from 'date-fns';
import { loadCompanyBranding } from '@/lib/companyBranding';
import SecondScreenSwitch from '@/components/shared/SecondScreenSwitch';
import ApproveInvoicesDialog from '@/components/invoicing/ApproveInvoicesDialog';
import SendApprovedDialog from '@/components/invoicing/SendApprovedDialog';
import { invoiceLineCount } from '@/lib/invoiceApproval';

export default function InvoicingCentre() {
  const { toast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [business, setBusiness] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [sendApprovedOpen, setSendApprovedOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [invoiceRows, bizPage] = await Promise.all([
        fetchAllRecords(base44.entities.Invoice, {}, '-created_date'),
        base44.entities.BusinessDetails.list({ sort: '-created_date', limit: 1 }),
        loadCompanyBranding(),
      ]);
      setInvoices(invoiceRows);
      setBusiness(bizPage.items?.[0] || {});
    } catch (error) {
      console.error(error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const outstanding = invoices.filter((i) => ['Sent', 'Overdue'].includes(i.status)).reduce((sum, i) => sum + (i.amount || 0), 0);
  const paid = invoices.filter((i) => i.status === 'Paid').reduce((sum, i) => sum + (i.amount || 0), 0);
  const exportCsv = () => {
    downloadCsv(
      'Invoices.csv',
      [
        { key: 'invoice_number', label: 'Invoice Number' }, { key: 'client_name', label: 'Billed To' },
        { key: 'biller_type', label: 'Biller Type' }, { key: 'participant_name', label: 'Participant' },
        { key: 'ndis_number', label: 'NDIS Number' }, { key: 'amount', label: 'Total ($)' },
        { key: 'issue_date', label: 'Issue Date' }, { key: 'due_date', label: 'Due Date' },
        { key: 'status', label: 'Status' }, { key: 'payment_terms', label: 'Payment Terms' },
        { key: 'paid_date', label: 'Paid Date' }, { key: 'notes', label: 'Notes' },
      ],
      invoices,
    );
    toast({ title: 'Invoices exported to CSV' });
  };

  const exportProda = async () => {
    const count = await exportProdaClaims(base44.entities.Invoice);
    if (!count) {
      toast({ title: 'No invoice lines to review', description: 'Only issued invoice lines are included.' });
      return;
    }
    toast({ title: 'Invoice line review exported', description: `${count} issued invoice${count === 1 ? '' : 's'} included. Internal review only; not a claim-upload file.` });
  };

  const approvedCount = invoices.filter((i) => i.status === "Approved" && i.approved_by_user_id && !i.send_attempt_at).length;
  const draftCount = invoices.filter((i) => i.status === 'Draft').length;

  const summary = useMemo(() => ({
    total: invoices.length,
    sent: invoices.filter((i) => i.status === 'Sent').length,
    paid: invoices.filter((i) => i.status === 'Paid').length,
    overdue: invoices.filter((i) => i.status === 'Overdue').length,
  }), [invoices]);

  return (
    <div className="finance-workspace mx-auto w-full max-w-[1440px] space-y-4">
      <SecondScreenSwitch current="invoicing" />
      <Tabs defaultValue="invoices">
        <ModuleShell
          icon={FileSpreadsheet}
          title="Invoicing Centre"
          subtitle="Create, send and track NDIS invoices with GST-free supports and payment tracking."
          moduleKey="invoicing"
          insightModule="invoicing"
          tabs={<InvoiceNavigation />}
          actions={
            <>
              <Button size="sm" onClick={() => setBuilderOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" />Generate Invoice
              </Button>
              <Button size="sm" variant="outline" className="border-border bg-white text-[#0A2B6D]" onClick={() => setApproveOpen(true)} disabled={loading || loadError || draftCount === 0}>
                Review &amp; approve drafts ({loading ? '…' : draftCount})
              </Button>
              <Button size="sm" variant="outline" className="border-border bg-white text-[#0A2B6D]" onClick={() => setSendApprovedOpen(true)} disabled={loading || loadError || approvedCount === 0}>
                <Send className="mr-1.5 h-4 w-4" />Send approved ({loading ? '…' : approvedCount})
              </Button>
              <Button size="sm" variant="outline" className="border-border bg-white text-[#0A2B6D]" onClick={exportCsv} disabled={loading || invoices.length === 0}>
                <FileDown className="mr-1.5 h-4 w-4" />Export CSV
              </Button>
              <Button size="sm" variant="outline" className="border-border bg-white text-[#0A2B6D]" onClick={exportProda} disabled={loading || invoices.length === 0}>
                <FileSpreadsheet className="mr-1.5 h-4 w-4" />Invoice line review CSV
              </Button>
            </>
          }
          small={[
            ['Total invoices', summary.total],
            ['Invoices sent', summary.sent],
            ['Invoices paid', summary.paid],
            ['Invoices overdue', summary.overdue],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-[11px] font-semibold uppercase tracking-wide">{label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{loading ? '…' : loadError ? '—' : value}</p>
            </div>
          ))}
        >
          {loadError && <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Invoice records could not be confirmed; totals and lists are unavailable.<Button size="sm" variant="outline" onClick={load}>Retry</Button></div>}
          <AgedReceivables invoices={invoices} onChanged={load} />

          {!business.business_name && !loading && (
            <Card><CardContent className="p-4 text-sm text-muted-foreground">Add your business name, address, contact details and banking details in Company Safe so they appear on every invoice.</CardContent></Card>
          )}

          <TabsContent value="invoices" className="mt-4 space-y-4">

          {loading ? (
            <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
          ) : loadError ? (
            <Card><CardContent className="p-8 text-center text-sm text-amber-900">Invoice register unavailable.</CardContent></Card>
          ) : invoices.length === 0 ? (
            <Card><CardContent className="p-10 text-center text-muted-foreground">No invoices yet. Click Generate invoice to create your first NDIS invoice.</CardContent></Card>
          ) : (
            <div className="space-y-3">
              {invoices.map((inv) => (
                <Card key={inv.id} className={`border-l-4 ${inv.status === 'Paid' ? 'border-l-emerald-500' : inv.status === 'Overdue' ? 'border-l-rose-500' : inv.status === 'Sent' ? 'border-l-sky-500' : inv.status === 'Approved' ? 'border-l-violet-500' : 'border-l-slate-300'}`}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium">{inv.invoice_number}{inv.client_name ? ` · ${inv.client_name}` : ''}{inv.participant_name ? ` (${inv.participant_name})` : ''}</p>
                      <p className="text-sm text-muted-foreground">
                        {inv.issue_date ? `Issued ${format(new Date(inv.issue_date), 'd MMM yyyy')}` : ''}
                        {inv.due_date ? ` · Due ${format(new Date(inv.due_date), 'd MMM yyyy')}` : ''}
                        {` · ${invoiceLineCount(inv)} support line${invoiceLineCount(inv) === 1 ? '' : 's'}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">${(inv.amount || 0).toLocaleString('en-AU', { minimumFractionDigits: 2 })}</p>
                      <Badge className={statusTone(inv.status)}>{inv.status}</Badge>
                      {inv.status === 'Approved' && inv.send_attempt_at && <Badge className="bg-warning/10 text-warning">Delivery unconfirmed · review required</Badge>}
                      {["Sent", "Paid", "Overdue"].includes(inv.status) && <InvoiceFileButton invoice={inv} business={business} onChanged={load} />}
                      <Button variant="ghost" size="icon" title="Preview" onClick={() => setPreview(inv)}><FileSpreadsheet className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" title="Download PDF" onClick={() => downloadInvoicePdf(inv, business)}><FileDown className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" title="Print" onClick={() => printInvoicePdf(inv, business)}><Printer className="h-4 w-4" /></Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="bank"><BankReconciliation invoices={invoices} onChanged={load} /></TabsContent>
        <TabsContent value="finance">
          <FinanceSummary />
        </TabsContent>
        <TabsContent value="proda-xero" className="mt-3">
          <BestInClassBenchmarkSuite onRefresh={load} />
        </TabsContent>
        </ModuleShell>
      </Tabs>

      <ApproveInvoicesDialog open={approveOpen} onOpenChange={setApproveOpen} onApproved={load} />
      <SendApprovedDialog open={sendApprovedOpen} onOpenChange={setSendApprovedOpen} invoices={invoices} business={business} onChanged={load} />

      <InvoiceBuilder open={builderOpen} onClose={() => setBuilderOpen(false)} onSaved={load} invoiceCount={invoices.length} />

      {/* Preview dialog */}
      <Dialog open={!!preview} onOpenChange={(next) => { if (!next) setPreview(null); }}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Invoice preview - {preview?.invoice_number}</DialogTitle></DialogHeader>
          {preview && (
            <div className="space-y-4">
              <InvoicePreview invoice={preview} business={business} />
              <InvoiceShiftDrill invoice={preview} />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => printInvoicePdf(preview, business)}><Printer className="h-4 w-4" />Print</Button>
            <Button onClick={() => downloadInvoicePdf(preview, business)}><FileDown className="h-4 w-4" />Download PDF</Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
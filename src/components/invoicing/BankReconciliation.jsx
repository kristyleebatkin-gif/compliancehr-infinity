import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, Landmark, CheckCircle2, Trash2, Upload, BookmarkPlus, FileUp } from 'lucide-react';
import { fetchAllRecords } from '@/lib/csvExport';
import { exactPaymentMatch, isCalendarDate, cents } from '@/lib/financeIntegrity';
import { suggestFor, describeKeyword, recordRuleUse, saveRule, deleteRule, parseStatementCsv } from '@/lib/bankMatchRules';
import { isUnsentInvoice } from '@/lib/invoiceApproval';

const money = (v) => `$${Number(v || 0).toLocaleString('en-AU', { minimumFractionDigits: 2 })}`;

// Bank reconciliation: paste your bank statement lines (CSV, one per row:
// date,description,amount), auto-match them against unpaid invoices, and
// confirm matches to mark invoices Paid with the time and user stamped.
export default function BankReconciliation({ invoices, onChanged }) {
  const { toast } = useToast();
  const [lines, setLines] = useState(null);
  const [rules, setRules] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(null);

  const load = () => {
    setLines(null); setLoadError(false);
    Promise.all([
      fetchAllRecords(base44.entities.BankStatementLine, {}, '-statement_date'),
      base44.entities.BankRule.filter({ direction: 'money_in' }, { limit: 200 }),
    ])
      .then(([p, r]) => { setLines(p || []); setRules(r.items || []); })
      .catch(() => { setLoadError(true); setLines(null); setRules([]); });
  };

  useEffect(() => { load(); }, []);

  const importLines = async () => {
    const parsed = parseStatementCsv(csv);
    if (!parsed.length) {
      toast({ title: 'Nothing to import', description: 'Use one line per statement row: date,description,amount', variant: 'destructive' });
      return;
    }
    if (parsed.some(line => !isCalendarDate(line.statement_date) || cents(line.amount) === null || !String(line.description || '').trim())) { toast({ title: 'Invalid statement row', description: 'Check dates, descriptions and amounts.', variant: 'destructive' }); return; }
    setBusy('import');
    try {
      const saved = await fetchAllRecords(base44.entities.BankStatementLine, {}, '-statement_date');
      const key = l => JSON.stringify([l.statement_date, String(l.description).trim(), cents(l.amount)]);
      const keys = new Set(saved.map(key));
      const fresh = parsed.filter(l => { const k = key(l); if (keys.has(k)) return false; keys.add(k); return true; });
      if (fresh.length) await base44.entities.BankStatementLine.bulkCreate(fresh);
      toast({ title: 'Statement import reviewed', description: `${fresh.length} new, ${parsed.length - fresh.length} possible duplicates skipped. Check repeated identical payments separately.` });
      setCsv(''); load();
    } catch (error) { toast({ title: 'Import could not be confirmed', description: error.message, variant: 'destructive' }); }
    finally { setBusy(null); }
  };

  // Open invoices as matcher entries, keyed by billed-to name. Only invoices that have actually
  // been sent can be paid, so drafts and approved-but-unsent invoices are left out.
  const entries = (invoices || [])
    .filter((i) => i.status !== 'Paid' && !isUnsentInvoice(i))
    .map((i) => ({ doc: i, name: i.client_name || i.participant_name || '', amount: Number(i.amount || 0) }));

  const suggestionFor = (line) => {
    if (line.matched_invoice_id) return { doc: invoices.find((i) => i.id === line.matched_invoice_id) || null, rule: null, basis: 'linked' };
    return suggestFor(line, rules, entries);
  };

  const doSaveRule = async (line, inv) => {
    setBusy(`rule-${line.id}`);
    const name = inv.client_name || inv.participant_name || '';
    const keyword = describeKeyword(line.description) || name;
    const me = await base44.auth.me().catch(() => null);
    await saveRule('money_in', keyword, name, me?.full_name || me?.email || '');
    setBusy(null);
    load();
    toast({ title: 'Bank rule saved', description: `Lines containing "${keyword}" will now be matched to ${name} automatically.` });
  };

  const confirmMatch = async (line, inv, rule) => {
    if (!exactPaymentMatch(line, inv)) { toast({ title: 'Exact issued-invoice payment required', description: 'Partial, duplicate or unissued payments need separate review.', variant: 'destructive' }); return; }
    if (!window.confirm(`Confirm actual bank receipt ${money(line.amount)} on ${line.statement_date} for ${inv.invoice_number}? Verify payer and reference against the original statement.`)) return;
    setBusy(line.id);
    let linked = false;
    try {
      const me = await base44.auth.me();
      const [freshLine, freshInvoice, existing] = await Promise.all([
        base44.entities.BankStatementLine.get(line.id),
        base44.entities.Invoice.get(inv.id),
        base44.entities.BankStatementLine.filter({ matched_invoice_id: inv.id }, { limit: 2 }),
      ]);
      if (!me?.id || !exactPaymentMatch(freshLine, freshInvoice) || existing.items?.length) throw new Error('Record changed, duplicate match, or invalid payment. Reload.');
      const savedLine = await base44.entities.BankStatementLine.update(line.id, { matched_invoice_id: inv.id, reconciled: true, reconciled_at: new Date().toISOString(), reconciled_by: me.full_name || me.email || me.id });
      if (savedLine?.id !== line.id || !savedLine.reconciled) throw new Error('Bank link not confirmed. Reload before retrying.');
      linked = true;
      const saved = await base44.entities.Invoice.update(inv.id, { status: 'Paid', paid_date: freshLine.statement_date });
      if (saved?.id !== inv.id || saved.status !== 'Paid') throw new Error('Invoice status not confirmed.');
      if (rule) await recordRuleUse(rule).catch(() => {});
      toast({ title: `Reconciled: ${inv.invoice_number} marked Paid` });
    } catch (error) {
      toast({ title: linked ? 'Bank evidence saved; invoice reconciliation pending' : 'Match could not be confirmed', description: error.message + ' Check records before retrying.', variant: 'destructive' });
    } finally { setBusy(null); load(); onChanged?.(); }
  };

  const TONE = (line) => {
    if (line.reconciled) return 'bg-safe/15 text-safe border-transparent';
    const s = suggestionFor(line);
    if (s.basis === 'rule') return 'bg-teal/15 text-teal border-transparent';
    if (s.doc) return 'bg-warning/15 text-warning border-transparent';
    return 'bg-muted text-muted-foreground';
  };

  const unreconciledCount = (lines || []).filter((l) => !l.reconciled).length;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 text-white shadow-sm"><Landmark className="h-4 w-4" /></div>
          <div>
            <p className="text-sm font-bold">Bank reconciliation</p>
            <p className="text-xs text-muted-foreground">Import statement lines, match them to invoices, and mark invoices paid.</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {lines !== null && <Badge className={unreconciledCount ? 'bg-warning/15 text-warning border-transparent' : 'bg-safe/15 text-safe border-transparent'}>{unreconciledCount ? `${unreconciledCount} to reconcile` : lines.length ? 'All imported lines reconciled' : 'No statement lines'}</Badge>}
          </div>
        </div>

        {loadError && <p role="alert" className="mb-3 text-sm text-destructive">Statement records could not be loaded. <Button variant="outline" onClick={load}>Retry</Button></p>}
        <div className="grid gap-1.5">
          <Label>Paste bank statement lines (one per row: date,description,amount)</Label>
          <Textarea aria-label="Paste bank statement lines (one per row: date,description,amount)" rows={4} placeholder={'2026-10-20,Direct deposit INV-0001,1250.00\n2026-10-21,Card fee,15.00'} value={csv} onChange={(e) => setCsv(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={importLines} disabled={busy === 'import' || !csv.trim()}>
              {busy === 'import' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Import lines
            </Button>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent">
              <FileUp className="h-4 w-4" />Upload CSV file
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); e.target.value = ''; }} />
            </label>
          </div>
        </div>

        {lines === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading statement lines...</div>
        ) : lines.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No statement lines yet. Paste your bank statement above and import.</p>
        ) : (
          <div className="mt-4 space-y-2">
            {lines.map((line) => {
              const { doc: inv, rule, basis } = suggestionFor(line);
              return (
                <div key={line.id} className={`rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5 ${line.reconciled ? 'border-l-4 border-l-emerald-500' : basis === 'rule' ? 'border-l-4 border-l-teal-500' : inv ? 'border-l-4 border-l-amber-400' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{line.description || 'Bank line'}</p>
                      <p className="text-xs text-muted-foreground">
                        {line.statement_date || 'no date'}
                        {line.reconciled && line.reconciled_by ? ` · reconciled by ${line.reconciled_by}` : ''}
                        {inv ? ` · matches ${inv.invoice_number}${basis === 'name' ? ' (by name)' : basis === 'amount' ? ' (by amount)' : ''}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold tabular-nums">{money(line.amount)}</p>
                      <Badge className={TONE(line)}>{line.reconciled ? 'Reconciled' : basis === 'rule' ? 'Rule match' : basis === 'amount' ? 'Amount match' : basis === 'name' ? 'Name match' : 'No match'}</Badge>
                      {!line.reconciled && inv && (
                        <>
                          <Button size="sm" onClick={() => confirmMatch(line, inv, rule)} disabled={busy === line.id || !exactPaymentMatch(line, inv)}>
                            {busy === line.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}Match & mark paid
                          </Button>
                          {basis !== 'rule' && (
                            <Button size="sm" variant="ghost" onClick={() => doSaveRule(line, inv)} disabled={busy === `rule-${line.id}`} title="Remember this match as a bank rule">
                              {busy === `rule-${line.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookmarkPlus className="h-3.5 w-3.5" />}Save as rule
                            </Button>
                          )}
                        </>
                      )}
                      {!line.reconciled && !inv && line.amount > 0 && invoices.some((i) => exactPaymentMatch(line, i)) && (
                        <select
                          className="h-8 max-w-[220px] rounded-md border border-input bg-background px-2 text-xs"
                          defaultValue=""
                          onChange={(e) => { const chosen = invoices.find((i) => i.id === e.target.value); if (chosen) confirmMatch(line, chosen); }}
                          disabled={busy === line.id}
                        >
                          <option value="">Match to an invoice...</option>
                          {invoices.filter((i) => exactPaymentMatch(line, i)).map((i) => (
                            <option key={i.id} value={i.id}>{i.invoice_number} - {money(i.amount)}</option>
                          ))}
                        </select>
                      )}
                      {line.reconciled && <span className="text-xs text-muted-foreground">Corrections require an authorised reconciliation review.</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rules.length > 0 && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-teal-700">Bank rules - money in ({rules.length})</p>
            <div className="space-y-1">
              {rules.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs">
                  <span><span className="font-mono font-semibold">{r.keyword}</span> → {r.target_name || '(any)'} · used {r.use_count || 0}×</span>
                  <Button size="sm" variant="ghost" className="h-7 text-destructive" onClick={async () => { await deleteRule(r.id); load(); }}><Trash2 className="h-3 w-3" />Delete</Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
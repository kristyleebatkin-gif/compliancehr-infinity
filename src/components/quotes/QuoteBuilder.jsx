import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SUPPORT_ITEMS, lineAmount, PRICE_GUIDE_VERSION } from '@/lib/ndisPriceGuide';
import { Plus, Trash2 } from 'lucide-react';
import { format, addDays } from 'date-fns';
import { cents, isCalendarDate, invoiceNumber, sumLineCents } from '@/lib/financeIntegrity';
import { parseLineItems } from '@/lib/ndisPriceGuide';
import { useToast } from '@/components/ui/use-toast';
import QuotePreview from '@/components/quotes/QuotePreview';
import AiItemSuggest from '@/components/invoicing/AiItemSuggest';
import financeDocumentDefaults from '@/components/invoicing/financeDocumentDefaults';
import SupportLineFields from '@/components/invoicing/SupportLineFields';

const today = () => format(new Date(), 'yyyy-MM-dd');

export default function QuoteBuilder({ open, onOpenChange, editing, business, onSaved }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);
  const [lines, setLines] = useState([]);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowPreview(false);
    if (editing) {
      setForm({ ...editing, terms_conditions: editing.terms_conditions ?? financeDocumentDefaults(business).terms_conditions });
      setLines(parseLineItems(editing.line_items));
    } else {
      const validity = Number(business?.quote_validity_days) || 30;
      setForm({
        client_name: '', client_email: '', client_address: '', biller_type: 'Plan Manager',
        participant_name: '', ndis_number: '', participant_address: '',
        issue_date: today(), expiry_date: format(addDays(new Date(), validity), 'yyyy-MM-dd'),
        terms_conditions: financeDocumentDefaults(business).terms_conditions, notes: financeDocumentDefaults(business).notes, status: 'Draft',
      });
      setLines([{ code: '', description: '', unit: 'hour', qty: 1, unit_price: 0 }]);
    }
  }, [open, editing, business]);

  const subtotal = useMemo(() => sumLineCents(lines) / 100, [lines]);

  const setLine = (index, patch) => setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  const pickItem = (index, itemIndex) => {
    const item = SUPPORT_ITEMS[itemIndex];
    setLine(index, { code: item.code, description: item.description, unit: item.unit, unit_price: 0 });
  };

  const save = async () => {
    if (!form.client_name?.trim() || !lines.length || !isCalendarDate(form.issue_date) || !isCalendarDate(form.expiry_date) || form.expiry_date < form.issue_date || lines.some(l => !l.description?.trim() || !l.code?.trim() || !l.unit?.trim() || !Number.isFinite(Number(l.qty)) || Number(l.qty) <= 0 || !(cents(l.unit_price) > 0) || !l.evidence_reference?.trim())) {
      toast({ title: 'Review quote details', description: 'Provide valid dates, item code, description, unit, positive quantity, price and rate reference for every line.', variant: 'destructive' }); return;
    }
    setSaving(true);
    try {
      const keys = ['client_name','client_email','client_address','biller_type','participant_name','ndis_number','participant_address','issue_date','expiry_date','terms_conditions','notes'];
      const data = { ...Object.fromEntries(keys.map(k => [k, form[k]])), status: 'Draft', line_items: JSON.stringify(lines), subtotal, total: subtotal };
      let saved;
      if (editing) {
        const fresh = await base44.entities.Quote.get(editing.id);
        if (fresh.status !== 'Draft' || fresh.send_attempt_at || fresh.updated_date !== editing.updated_date) throw new Error('This quote has changed or is no longer editable. Duplicate it for a new draft.');
        saved = await base44.entities.Quote.update(editing.id, data);
      } else {
        saved = await base44.entities.Quote.create({ ...data, quote_number: invoiceNumber('Q') });
      }
      if (!saved?.id) throw new Error('Save not confirmed. Reload the register before retrying.');
      toast({ title: 'Quote draft saved', description: 'Review the draft before sending. No issued copy has been automatically filed.' });
      onOpenChange(false); await onSaved();
    } catch (error) { toast({ title: 'Quote save could not be confirmed', description: error.message, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  if (!form) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`max-h-[92vh] overflow-y-auto ${showPreview ? 'sm:max-w-4xl' : 'sm:max-w-2xl'}`}>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit quote' : 'New quote'}</DialogTitle>
        </DialogHeader>
        <div className="flex gap-1.5">
          <Button variant={showPreview ? 'outline' : 'default'} size="sm" className="h-7 text-xs" onClick={() => setShowPreview(false)}>Edit details</Button>
          <Button variant={showPreview ? 'default' : 'outline'} size="sm" className="h-7 text-xs" onClick={() => setShowPreview(true)}>Live preview</Button>
        </div>
        {showPreview ? (
          <QuotePreview quote={{ ...form, line_items: JSON.stringify(lines), quote_number: editing?.quote_number || 'Preview' }} business={business} />
        ) : (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Quote for (client) *</Label><Input aria-label="Quote for (client)" value={form.client_name || ''} onChange={(e) => setForm({ ...form, client_name: e.target.value })} placeholder="Participant, plan manager or NDIA" /></div>
            <div className="grid gap-1.5"><Label>Biller type</Label>
              <Select value={form.biller_type} onValueChange={(v) => setForm({ ...form, biller_type: v })}>
                <SelectTrigger aria-label="Biller type"><SelectValue /></SelectTrigger>
                <SelectContent>{['Participant', 'Plan Manager', 'NDIA', 'Other'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Client email (for sending)</Label><Input aria-label="Client email (for sending)" type="email" value={form.client_email || ''} onChange={(e) => setForm({ ...form, client_email: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Client address</Label><Input aria-label="Client address" value={form.client_address || ''} onChange={(e) => setForm({ ...form, client_address: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5"><Label>Participant</Label><Input aria-label="Participant" value={form.participant_name || ''} onChange={(e) => setForm({ ...form, participant_name: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>NDIS number</Label><Input aria-label="NDIS number" value={form.ndis_number || ''} onChange={(e) => setForm({ ...form, ndis_number: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Participant address</Label><Input aria-label="Participant address" value={form.participant_address || ''} onChange={(e) => setForm({ ...form, participant_address: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5"><Label>Quote date</Label><Input aria-label="Quote date" type="date" value={form.issue_date || ''} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Valid until</Label><Input aria-label="Valid until" type="date" value={form.expiry_date || ''} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Status</Label><p className="text-sm font-semibold">Draft</p></div>
          </div>

          <div className="rounded-xl border border-border/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground/50">Support line items</p>
                <p className="text-[11px] text-muted-foreground">{PRICE_GUIDE_VERSION} — reference only; enter reviewed prices</p>
              </div>
              <div className="flex items-center gap-2">
                <AiItemSuggest mode="quote" onAdd={(newLines) => setLines([...lines, ...newLines.map(line => ({ ...line, unit_price: 0, evidence_reference: "" }))])} />
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setLines([...lines, { code: '', description: '', unit: 'hour', qty: 1, unit_price: 0 }])}>
                  <Plus className="h-3 w-3" />Add line
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              {lines.map((line, index) => (
                <div key={index} className="space-y-1.5 rounded-lg bg-muted/40 p-2.5">
                  <div className="flex gap-2">
                    <Select value="" onValueChange={(v) => pickItem(index, Number(v))}>
                      <SelectTrigger className="h-8 flex-1 text-xs"><SelectValue placeholder="Select NDIS support item..." /></SelectTrigger>
                      <SelectContent className="max-h-72">
                        {SUPPORT_ITEMS.map((item, i) => (
                          <SelectItem key={i} value={String(i)}>{item.description} — ${item.rate}/{item.unit}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button aria-label="Remove quote line" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setLines(lines.filter((_, i) => i !== index))}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                  </div>
                  <Input aria-label="Description" className="h-8 text-xs" placeholder="Description" value={line.description} onChange={(e) => setLine(index, { description: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Input aria-label="Code" className="h-8 text-xs" placeholder="Code" value={line.code} onChange={(e) => setLine(index, { code: e.target.value })} />
                    <Input aria-label="Unit" className="h-8 text-xs" placeholder="Unit" value={line.unit} onChange={(e) => setLine(index, { unit: e.target.value })} />
                    <Input aria-label="Qty" className="h-8 text-xs" type="number" step="0.01" placeholder="Qty" value={line.qty} onChange={(e) => setLine(index, { qty: e.target.value })} />
                    <Input aria-label="Rate" className="h-8 text-xs" type="number" step="0.01" placeholder="Rate" value={line.unit_price} onChange={(e) => setLine(index, { unit_price: e.target.value })} />
                  </div>
                  <SupportLineFields line={line} onChange={(patch) => setLine(index, patch)} />
                  <Label>Rate source / agreement reference *</Label><Input aria-label="Rate source / agreement reference" value={line.evidence_reference || ""} onChange={e => setLine(index, { evidence_reference: e.target.value })} />
                  <p className="text-right text-xs font-medium">Amount: ${lineAmount(line).toFixed(2)}</p>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-end border-t border-border/60 pt-2 text-sm font-bold">Quote total: ${subtotal.toFixed(2)} <span className="ml-2 text-xs font-normal text-muted-foreground">(tax treatment requires review)</span></div>
          </div>

          <div className="grid gap-1.5"><Label>Quote terms and conditions</Label><Textarea aria-label="Quote terms and conditions" rows={3} value={form.terms_conditions || ''} onChange={(e) => setForm({ ...form, terms_conditions: e.target.value })} /></div>
          <div className="grid gap-1.5"><Label>Notes</Label><Textarea aria-label="Notes" rows={2} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <Button onClick={save} disabled={saving || !form.client_name?.trim()}>{editing ? 'Save changes' : 'Create quote'}</Button>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
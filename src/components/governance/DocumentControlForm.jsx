import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DOCUMENT_CATEGORIES } from '@/lib/governanceFramework';
import { Loader2 } from 'lucide-react';
import { canEditDocumentDraft, documentDraftPayload, documentControlScope, sameDocumentScope } from '@/lib/documentControlSafety';

const EMPTY = {
  title: '', document_id: '', version: 'v1.0', status: 'Draft', document_category: 'Policy',
  business_unit: '', owner: '', approved_by: '', approval_date: '', review_date: '',
  superseded_version: '', change_summary: '', file_url: '', notes: '',
};

export default function DocumentControlForm({ open, onOpenChange, record, scope, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm({ ...EMPTY, ...(record || {}) });
  }, [open, record]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (!form.title.trim() || !form.document_id.trim()) {
      setError('A document title and document ID are required.');
      return;
    }
    if (!canEditDocumentDraft(record)) {setError('This version is locked in the document editor.');return;}
    setSaving(true);
    setError('');
    try {
      const actor = await base44.auth.me();
      if(!scope?.canManage||!sameDocumentScope(scope,documentControlScope(actor)))throw new Error('Document access changed.');
      const current = record?.id ? await base44.entities.DocumentControl.get(record.id) : null;
      if (record?.id && (!current || current.tenant_id!==scope.tenantId || current.status !== 'Draft' || current.version !== record.version ||
        current.document_id !== record.document_id || current.updated_date !== record.updated_date)) {
        throw new Error('The document version has changed or is locked. Close and refresh the register.');
      }
      const payload = documentDraftPayload(form, record);
      if (record?.id) await base44.entities.DocumentControl.update(record.id, payload);
      else await base44.entities.DocumentControl.create({...payload,tenant_id:scope.tenantId});
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'The document could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const field = (label, key, type = 'text') => (
    <div className="space-y-1">
      <Label className="text-xs font-bold">{label}</Label>
      <Input disabled={saving || !canEditDocumentDraft(record) || Boolean(record?.id && ['document_id','version'].includes(key))} type={type} value={form[key] || ''} onChange={(event) => set(key)(event.target.value)} />
    </div>
  );

  const choice = (label, key, options) => (
    <div className="space-y-1">
      <Label className="text-xs font-bold">{label}</Label>
      <Select disabled={saving || !canEditDocumentDraft(record)} value={form[key]} onValueChange={set(key)}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{record?.id ? 'Edit controlled document' : 'New controlled document'}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {field('Document Title', 'title')}
          {field('Document ID', 'document_id')}
          {field('Version', 'version')}
          <div className="text-sm">Status: {record?.status || 'Draft'}</div>
          {choice('Document Category', 'document_category', DOCUMENT_CATEGORIES)}
          {field('Business Unit', 'business_unit')}
          {field('Document Owner', 'owner')}
          {field('Review Date', 'review_date', 'date')}
          {field('Document Link', 'file_url')}
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs font-bold">Change Summary</Label>
            <Textarea aria-label="Change Summary" disabled={saving || !canEditDocumentDraft(record)} rows={2} value={form.change_summary} onChange={(event) => set('change_summary')(event.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs font-bold">Notes</Label>
            <Textarea aria-label="Notes" disabled={saving || !canEditDocumentDraft(record)} rows={2} value={form.notes} onChange={(event) => set('notes')(event.target.value)} />
          </div>
        </div>

        {error && <p className="mt-2 text-sm font-semibold text-[#FF2E9A]">{error}</p>}

        <DialogFooter className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Released and historical versions cannot be changed or deleted in this editor.</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving || !canEditDocumentDraft(record)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {record?.id ? 'Save document' : 'Create in draft'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DOCUMENT_CATEGORIES } from '@/lib/governanceFramework';
import { Loader2 } from 'lucide-react';
import { canEditDocumentDraft, confirmDocumentDraft, DocumentWriteUncertain } from '@/lib/documentControlSafety';

const EMPTY = {
  title: '', document_id: '', version: 'v1.0', status: 'Draft', document_category: 'Policy',
  business_unit: '', owner: '', approved_by: '', approval_date: '', review_date: '',
  superseded_version: '', change_summary: '', file_url: '', notes: '',
};

export default function DocumentControlForm({ open, onOpenChange, record, scope, onSaved, onUncertain }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending=useRef(false);
  const locked=useRef(false);
  const [uncertain,setUncertain]=useState(false);

  useEffect(() => {
    if (!open || locked.current) return;
    setError('');
    setForm({ ...EMPTY, ...(record || {}) });
  }, [open, record]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (pending.current || locked.current) return;
    if (!form.title.trim() || !form.document_id.trim()) {
      setError('A document title and document ID are required.');
      return;
    }
    if (!canEditDocumentDraft(record)) {setError('This version is locked in the document editor.');return;}
    pending.current=true;
    setSaving(true);
    setError('');
    try {
      await confirmDocumentDraft(base44,scope,record,form);
    } catch (err) {
      if(err instanceof DocumentWriteUncertain) {
        locked.current=true;setUncertain(true);onUncertain();
        setError(err.message);
      } else {
        setError('The draft was not submitted. Check the document ID, register and your access before retrying.');
      }
      pending.current=false;setSaving(false);
      return;
    }
    try {
      await onSaved();
    } finally {
      pending.current=false;setSaving(false);onOpenChange(false);
    }
  };

  const field = (label, key, type = 'text') => (
    <div className="space-y-1">
      <Label className="text-xs font-bold">{label}</Label>
      <Input disabled={saving || uncertain || !canEditDocumentDraft(record) || Boolean(record?.id && ['document_id','version'].includes(key))} type={type} value={form[key] || ''} onChange={(event) => set(key)(event.target.value)} />
    </div>
  );

  const choice = (label, key, options) => (
    <div className="space-y-1">
      <Label className="text-xs font-bold">{label}</Label>
      <Select disabled={saving || uncertain || !canEditDocumentDraft(record)} value={form[key]} onValueChange={set(key)}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={next=>{if(!pending.current)onOpenChange(next);}}>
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
            <Textarea aria-label="Change Summary" disabled={saving || uncertain || !canEditDocumentDraft(record)} rows={2} value={form.change_summary} onChange={(event) => set('change_summary')(event.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs font-bold">Notes</Label>
            <Textarea aria-label="Notes" disabled={saving || uncertain || !canEditDocumentDraft(record)} rows={2} value={form.notes} onChange={(event) => set('notes')(event.target.value)} />
          </div>
        </div>

        {error && <p className="mt-2 text-sm font-semibold text-[#FF2E9A]">{error}</p>}

        <DialogFooter className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Released and historical versions cannot be changed or deleted in this editor.</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>{uncertain ? "Close and reconcile" : "Cancel"}</Button>
            <Button onClick={save} disabled={saving || uncertain || !canEditDocumentDraft(record)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {record?.id ? 'Save document' : 'Create in draft'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

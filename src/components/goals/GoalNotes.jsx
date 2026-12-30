import React, { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Download, FileText, Loader2, Plus, Trash2, UploadCloud } from 'lucide-react';
import { format } from 'date-fns';
import { actorScope, requireSameActor, assertExactRecord, validatePage, validId, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';

const TYPES = ['Progress Note', 'Progress Report'];
const DEFAULT_NOTE_API = base44.entities.GoalProgressNote;

export default function GoalNotes({ goal, participantName, readOnly = false, api = DEFAULT_NOTE_API }) {
  const { toast } = useToast();
  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const locked = useRef(false);
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({ entry_type: 'Progress Note', notes: '' });

  const load = useCallback(async (cursor = null) => {
    if (!goal?.id) return;
    setLoading(true); setError('');
    try {
      const [page, count] = await Promise.all([
        api.filter({ goal_id: goal.id }, { sort: '-created_date', limit: 50, cursor }),
        api.count({ goal_id: goal.id }),
      ]);
      validatePage(page);
      if (!Number.isSafeInteger(count) || count < 0 || page.items.some(item => item.goal_id !== goal.id)) throw new Error('Could not verify the progress note list.');
      setEntries((current) => cursor ? [...current, ...page.items] : page.items);
      setTotal(count);
      setNextCursor(page.has_more ? page.next_cursor : null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }, [goal?.id, api]);

  useEffect(() => { load(); }, [load]);

  // Participants see their own note history read-only; staff record the notes.
  const resolveParticipantUserId = async (name) => {
    if (!name) return '';
    try {
      const page = await base44.entities.ParticipantProfile.filter({ full_name: name }, { limit: 2, fields: ['email'] });
      if (!Array.isArray(page?.items) || page.items.length !== 1 || page.has_more) return '';
      const email = page.items[0]?.email;
      if (!email) return '';
      const users = await base44.entities.User.list();
      if (!Array.isArray(users)) return '';
      const matches = users.filter(u => String(u.email || '').toLowerCase() === String(email).toLowerCase());
      return matches.length === 1 ? matches[0].id || '' : '';
    } catch {
      return '';
    }
  };

  const save = async () => {
    if (locked.current || uncertain || (!form.notes.trim() && !file)) return;
    locked.current = true; setSaving(true);
    let attempted = false;
    try {
      const me = await base44.auth.me();
      const scope = actorScope(me);
      if (!scope || !validId(goal?.id) || !participantName || goal.tenant_id !== scope.tenantId) throw new Error('The active goal workspace could not be verified.');
      let file_uri;
      let file_name;
      if (file) {
        const uploaded = await base44.integrations.Core.UploadPrivateFile({ file });
        if (typeof uploaded?.file_uri !== 'string' || !uploaded.file_uri) throw new Error('Attachment upload was not confirmed.');
        file_uri = uploaded.file_uri;
        file_name = file.name;
      }
      const participant_user_id = api === DEFAULT_NOTE_API ? await resolveParticipantUserId(participantName) : '';
      const values = {
        goal_id: goal.id,
        participant_name: participantName,
        participant_user_id,
        entry_type: form.entry_type,
        notes: form.notes,
        file_uri,
        file_name,
        recorded_by: me.full_name || me.email || '',
        recorded_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' }),
      };
      await requireSameActor(base44, scope);
      attempted = true;
      const response = await api.create(values);
      if (!validId(response?.id)) throw new Error(UNCONFIRMED_WRITE);
      await requireSameActor(base44, scope);
      if (typeof api.get !== 'function') throw new Error(UNCONFIRMED_WRITE);
      const saved = await api.get(response.id);
      const expected = { id: response.id, tenant_id: scope.tenantId, goal_id: values.goal_id, participant_name: values.participant_name,
        entry_type: values.entry_type, notes: values.notes, file_uri: values.file_uri || '', file_name: values.file_name || '', recorded_date: values.recorded_date, recorded_by: values.recorded_by };
      assertExactRecord(saved, expected, ['file_uri', 'file_name']);
      if (participant_user_id && saved.participant_user_id !== participant_user_id) throw new Error(UNCONFIRMED_WRITE);
      await requireSameActor(base44, scope);
      setForm({ entry_type: 'Progress Note', notes: '' });
      setFile(null); setOpen(false);
      toast({ title: `${form.entry_type} record confirmed` });
      await load();
    } catch {
      setUncertain(attempted);
      toast({ title: attempted ? 'Save not confirmed' : 'Could not start saving', description: attempted ? UNCONFIRMED_WRITE : 'Check the active workspace and attachment. Your draft is retained.', variant: 'destructive' });
    } finally {
      locked.current = false; setSaving(false);
    }
  };

  const download = async (entry) => {
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: entry.file_uri });
      window.open(signed_url, '_blank');
    } catch (error) {
      toast({ title: 'Download failed', description: error.message, variant: 'destructive' });
    }
  };

  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted-foreground">
          <FileText className="h-3.5 w-3.5" /> Progress notes &amp; reports ({total})
        </div>
        {!readOnly && (
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setOpen(true)}>
            <Plus className="mr-1 h-3 w-3" />Add
          </Button>
        )}
      </div>

      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}<Button variant="outline" size="sm" onClick={() => load()}>Retry</Button></p>}
      {error ? null : loading ? (
        <div className="py-3 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" /></div>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">No progress notes or reports recorded yet.</p>
      ) : (
        <div className="mt-2 space-y-2">
          {entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border/60 bg-card p-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[11px]">{entry.entry_type}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {entry.recorded_date ? format(new Date(entry.recorded_date), 'd MMM yyyy') : ''}
                    {entry.recorded_by ? ` · ${entry.recorded_by}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {entry.file_uri && (
                    <Button variant="ghost" size="icon" className="h-7 w-7" title={`Download ${entry.file_name || 'file'}`} onClick={() => download(entry)}>
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {!readOnly && api.delete && (
                    <Button aria-label="Delete goal note" variant="ghost" size="icon" className="h-7 w-7" onClick={async () => { await api.delete(entry.id); await load(); }}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
              {entry.file_name && <p className="mt-1 flex items-center gap-1 text-xs text-teal"><FileText className="h-3 w-3" />{entry.file_name}</p>}
              {entry.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{entry.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {nextCursor && <Button variant="outline" size="sm" disabled={loading} onClick={() => load(nextCursor)}>Load more progress entries</Button>}
      <Dialog open={open} onOpenChange={value => { if (!saving && !uncertain) setOpen(value); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add progress entry</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label>Entry type</Label>
              <Select disabled={saving || uncertain} value={form.entry_type} onValueChange={(v) => setForm({ ...form, entry_type: v })}>
                <SelectTrigger aria-label="Entry type"><SelectValue /></SelectTrigger>
                <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Notes</Label><Textarea disabled={saving} readOnly={uncertain} aria-label="Notes" rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Progress observed, barriers, next steps..." /></div>
            <div className="grid gap-1.5">
              <Label>Attach report or note (optional, stored privately)</Label>
              <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm font-medium text-foreground/70 hover:bg-muted">
                {file ? file.name : <><UploadCloud className="h-4 w-4" />Choose file (PDF, Word, image...)</>}
                <input disabled={saving || uncertain} type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            {uncertain && <p role="alert" className="text-sm text-destructive">{UNCONFIRMED_WRITE} Close and review the existing records before recording another entry.</p>}
            {uncertain && <Button variant="outline" onClick={() => setOpen(false)}>Close without resubmitting</Button>}
            <Button onClick={save} disabled={saving || uncertain || (!form.notes.trim() && !file)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save entry
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
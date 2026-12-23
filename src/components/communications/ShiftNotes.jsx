import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Loader2, NotebookPen, Paperclip, X } from 'lucide-react';
import { NOTE_TYPES, SHIFT_TYPES, NOTE_TIPS, loadManagementEmails, openAttachment, exportCsv } from '@/lib/commTypes';
import { routeDiaryEntry } from '@/lib/commRouting';
import { useRole } from '@/lib/useRole';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { validRosterRange } from '@/lib/rostering';
import ShiftNoteAutoDetectionPanel, { processShiftNoteAutoTriggersOnSave } from '@/components/communications/ShiftNoteAutoDetectionPanel';

const emptyForm = () => ({
  participant_name: '', note_type: 'Shift Note', shift_type: '', staff_involved: [],
  date: new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' }), time: '', travel_km: '', travel_location: '',
  goal: '', medication_supervised: '', body: '', issues_concerns: '', incident_report: '',
});

export default function ShiftNotes({ selfOnly = false } = {}) {
  const { toast } = useToast();
  const { user } = useRole();
  const [participants, setParticipants] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [goals, setGoals] = useState([]);
  const [goalsStatus, setGoalsStatus] = useState('idle');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [readErrors, setReadErrors] = useState({});
  const [saveWarning, setSaveWarning] = useState('');
  const [archiving, setArchiving] = useState('');
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState([]);
  const [managementCopy, setManagementCopy] = useState(false);
  const [managerOptions, setManagerOptions] = useState([]);
  const [selectedManagers, setSelectedManagers] = useState([]);
  const [managerLoading, setManagerLoading] = useState(false);
  const [autoCreateActions, setAutoCreateActions] = useState(false);
  const [autoCreateRisks, setAutoCreateRisks] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filters, setFilters] = useState({ participant: '', note_type: '', shift_type: '', from: '', to: '', lifecycle: 'active' });

  const load = async () => {
    setLoading(true);
    try {
      const [entryPage, participantPage, staffPage] = await Promise.all([
        readDashboardCollection(options => base44.entities.CommunicationEntry.filter({ entry_kind: 'Shift Note' }, { sort: '-created_date', ...options })),
        readDashboardCollection(options => base44.entities.ParticipantProfile.filter({}, { sort: 'full_name', fields: ['id', 'full_name'], ...options })),
        readDashboardCollection(options => base44.entities.StaffProfile.filter({}, { sort: 'full_name', fields: ['id', 'full_name'], ...options })),
      ]);
      setItems(entryPage.items);
      setParticipants(participantPage.items);
      setStaffList(staffPage.items);
      setReadErrors({ notes: entryPage.error, participants: participantPage.error, staff: staffPage.error });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!managementCopy) return;
    let active = true;
    setManagerLoading(true);
    loadManagementEmails().then(contacts => {
      if (active) setManagerOptions([...new Map(contacts.filter(m => m.email).map(m => [m.email.trim().toLowerCase(), m])).values()]);
    }).catch(() => { if (active) setManagerOptions([]); }).finally(() => { if (active) setManagerLoading(false); });
    return () => { active = false; };
  }, [managementCopy]);

  useEffect(() => {
    const participant = form.participant_name;
    if (!participant) {
      setGoals([]);
      setGoalsStatus('idle');
      return undefined;
    }
    let current = true;
    setGoalsStatus('loading');
    if (readErrors.participants || participants.filter(p => p.full_name === participant).length !== 1) {
      setGoals([]); setGoalsStatus('error'); return;
    }
    readDashboardCollection(options => base44.entities.Goal.filter({ participant_name: participant }, { ...options, sort: '-created_date' })).then(({ items, error }) => {
      if (!current) return;
      setGoals(items);
      setGoalsStatus(error ? 'error' : 'ready');
    });
    return () => { current = false; };
  }, [form.participant_name, participants, readErrors.participants]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleStaff = (name) => set('staff_involved', form.staff_involved.includes(name)
    ? form.staff_involved.filter((s) => s !== name)
    : [...form.staff_involved, name]);

  const addFiles = (e) => {
    const incoming = Array.from(e.target.files || []);
    if (files.length + incoming.length > 5) {
      toast({ title: 'Choose up to five attachments', variant: 'destructive' }); e.target.value = ''; return;
    }
    setFiles(prev => [...prev, ...incoming]); e.target.value = '';
  };

  const filtered = items.filter((n) => (!filters.participant || n.person_name === filters.participant)
    && (!selfOnly || (n.sender_email === (user?.email || '') || (n.staff_involved || []).includes(user?.full_name || '')))
    && (filters.lifecycle === 'archived' ? n.lifecycle_status === 'Archived' : n.lifecycle_status !== 'Archived')
    && (!filters.note_type || n.note_type === filters.note_type)
    && (!filters.shift_type || n.shift_type === filters.shift_type)
    && (!filters.from || (n.entry_date || '') >= filters.from)
    && (!filters.to || (n.entry_date || '') <= filters.to));

  const canArchive = !selfOnly && ['admin', 'Provider Administrator', 'Compliance Manager', 'Administration'].includes(user?.role);
  const archive = async note => {
    if (!canArchive || note.lifecycle_status === 'Archived' || !window.confirm('Archive this shift note? It will remain in history. Linked service evidence may require manager review.')) return;
    setArchiving(note.id);
    try {
      const updated = await base44.entities.CommunicationEntry.update(note.id, { lifecycle_status: 'Archived', archived_at: new Date().toISOString() });
      if (!updated?.id || updated.lifecycle_status !== 'Archived') throw new Error('Archive write was not confirmed. Refresh before retrying.');
      toast({ title: 'Note archived', description: 'Kept in note history. Review linked service evidence if applicable.' });
      await load();
    } catch (error) { toast({ title: 'Archive not confirmed', description: error.message, variant: 'destructive' }); }
    finally { setArchiving(''); }
  };
  const save = async () => {
    if (!form.participant_name || !validRosterRange(form.date, form.date) || !form.body.trim()) {
      toast({ title: 'Participant, date and what happened are required', variant: 'destructive' });
      return;
    }
    if (readErrors.participants || participants.filter(p => p.full_name === form.participant_name).length !== 1) {
      toast({ title: 'Participant identity needs review', description: 'Select a uniquely matched participant from the complete directory.', variant: 'destructive' }); return;
    }
    if (!Number.isFinite(Number(form.travel_km || 0)) || Number(form.travel_km || 0) < 0) {
      toast({ title: 'Enter a valid travel distance', variant: 'destructive' }); return;
    }
    if (managementCopy && (!selectedManagers.length || managerLoading)) {
      toast({ title: 'Choose management recipients, or turn off the email copy', variant: 'destructive' }); return;
    }
    const goalRecord = goals.find(goal => goal.id === form.goal && goal.participant_name === form.participant_name);
    if (form.goal && !goalRecord) {
      toast({ title: 'Select a current goal for this participant', variant: 'destructive' });
      return;
    }
    const goalName = goalRecord?.goal || '';
    setSaving(true);
    setSaveWarning('');
    let savedRecord;
    try {
      const user = await base44.auth.me();
      if (!user?.id) throw new Error('Sign in before recording a note.');
      const uploaded = [];
      for (const file of files.slice(0, 5)) {
        const res = await base44.integrations.Core.UploadPrivateFile({ file });
        if (!res?.file_uri) throw new Error('Attachment upload could not be confirmed. Review files before saving again.');
        uploaded.push({ name: file.name, uri: res.file_uri });
      }
      const emails = managementCopy ? selectedManagers.filter(email => managerOptions.some(m => m.email.trim().toLowerCase() === email)) : [];
      if (managementCopy && !emails.length) throw new Error('The selected management recipients could not be confirmed.');
      const subject = `${form.note_type} - ${form.participant_name} - ${form.date}`;
      const record = await base44.entities.CommunicationEntry.create({
        entry_kind: 'Shift Note',
        person_type: 'Participant',
        person_name: form.participant_name,
        note_type: form.note_type,
        shift_type: form.shift_type,
        travel_km: Number(form.travel_km) || 0,
        travel_location: form.travel_location,
        goal: goalName,
        medication_supervised: form.medication_supervised,
        staff_involved: form.staff_involved,
        subject,
        body: form.body,
        issues_concerns: form.issues_concerns,
        incident_report: form.incident_report,
        entry_date: form.date,
        entry_time: form.time,
        attachments_json: JSON.stringify(uploaded),
        send_copy_emails: emails,
        management_copy: emails.length > 0,
        email_sent: false,
        sender_name: user?.full_name || '',
        sender_email: user?.email || '',
        module: 'Communications',
      });
      if (!record?.id) throw new Error('The note write was not confirmed. Check the diary before retrying.');
      savedRecord = record;
      const extraParts = [];
      const routing = await routeDiaryEntry(record);
      if (routing?.failures?.length) extraParts.push(...routing.failures);
      if (goalRecord) {
        try {
          const progress = await base44.entities.GoalProgressNote.create({
            goal_id: goalRecord.id,
            participant_name: form.participant_name,
            entry_type: form.note_type === 'Progress Reports' ? 'Progress Report' : 'Progress Note',
            notes: form.body,
            recorded_by: user?.full_name || '',
            recorded_date: form.date,
          });
          if (!progress?.id) throw new Error('Goal progress write unconfirmed');
          await base44.entities.CommunicationEntry.update(record.id, { goal_note_created: true });
          extraParts.push('Goal progress recorded');
        } catch {
          extraParts.push('Goal progress could not be confirmed');
        }
      }
      if (emails.length) {
        try {
          const detail = [
            `Type: ${form.note_type}`, `Participant: ${form.participant_name}`,
            form.shift_type && `Shift type: ${form.shift_type}`,
            form.staff_involved.length && `Staff: ${form.staff_involved.join(', ')}`,
            `Date: ${form.date} ${form.time || ''}`,
            form.travel_location && `Travel: ${form.travel_km || '0'} km at ${form.travel_location}`,
            form.medication_supervised && `Medication supervised: ${form.medication_supervised}`,
            goalName && `Relevant goal: ${goalName}`,
            form.incident_report && `Incident report: ${form.incident_report}`,
            '', form.body, form.issues_concerns && `Issues or concerns: ${form.issues_concerns}`,
          ].filter(Boolean).join('\n');
          const response = await base44.functions.invoke('sendProfessionalEmail', { recipients: emails, subject, body: detail, date: form.date });
          const result = response?.data;
          if (result?.ok === true && result.sent === emails.length && result.failed?.length === 0) {
            await base44.entities.CommunicationEntry.update(record.id, { email_sent: true });
          } else {
            extraParts.push('Some or all management email copies could not be confirmed');
          }
        } catch {
          extraParts.push('Management email copy could not be confirmed');
        }
      }
      const autoRes = await processShiftNoteAutoTriggersOnSave({
        noteText: form.body,
        issuesText: form.issues_concerns,
        participantName: form.participant_name,
        staffName: user?.full_name || form.staff_involved?.[0] || '',
        entryDate: form.date,
        noteId: record.id,
        autoCreateActions,
        autoCreateRisks,
      });
      if (autoRes.actionsCreated > 0) extraParts.push(`${autoRes.actionsCreated} follow-up action(s) auto-created`);
      if (autoRes.risksCreated > 0) extraParts.push(`${autoRes.risksCreated} risk(s) auto-recorded`);
      if (autoRes.failures?.length) extraParts.push(...autoRes.failures);
      toast({
        title: `${form.note_type} recorded`,
        description: extraParts.length > 0 ? extraParts.join(' · ') : 'The communication note was saved.',
      });
      setSaveWarning(extraParts.filter(p => /not confirmed|could not|withheld|failed/i.test(p)).join(' · '));
      setForm(emptyForm());
      setFiles([]);
      setManagementCopy(false);
      setSelectedManagers([]); setAutoCreateActions(false); setAutoCreateRisks(false);
      await load();
    } catch (error) {
      if (savedRecord?.id) {
        setSaveWarning('Note saved, but a follow-up step was not confirmed. Review note ' + savedRecord.id + ' before retrying any linked action.');
        setForm(emptyForm()); setFiles([]); setManagementCopy(false); setSelectedManagers([]); setAutoCreateActions(false); setAutoCreateRisks(false);
        await load();
      } else {
        toast({ title: 'Save not confirmed', description: error.message + ' Check the diary before retrying.', variant: 'destructive' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {saveWarning && <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">{saveWarning}</p>}
      {Object.values(readErrors).some(Boolean) && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 p-3 text-sm"><span>Some shift-note records or directories could not be fully loaded. Counts and exports may be unavailable.</span><Button variant="outline" size="sm" onClick={load}>Retry</Button></div>}
      <div className="rounded-2xl border border-border/60 bg-card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-extrabold"><NotebookPen className="h-4 w-4 text-brand" />Enter Shift Notes</div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="note-participant">Participant *</Label>
            <select id="note-participant" value={form.participant_name} onChange={(e) => { setGoals([]); setGoalsStatus('idle'); setAutoCreateActions(false); setAutoCreateRisks(false); setForm(previous => ({ ...previous, participant_name: e.target.value, goal: '' })); }} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select participant -</option>
              {participants.map((p) => <option key={p.id} value={p.full_name} disabled={participants.filter(item => item.full_name === p.full_name).length !== 1}>{p.full_name}{participants.filter(item => item.full_name === p.full_name).length !== 1 ? ' — identity review required' : ''}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note-type">Note type</Label>
            <select id="note-type" value={form.note_type} onChange={(e) => set('note_type', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              {NOTE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note-shift-type">Shift type</Label>
            <select id="note-shift-type" value={form.shift_type} onChange={(e) => set('shift_type', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select shift type -</option>
              {SHIFT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="shift-note-goal">Relevant goal</Label>
            <select id="shift-note-goal" disabled={goalsStatus !== 'ready'} value={form.goal} onChange={(e) => set('goal', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select goal -</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.goal}</option>)}
            </select>
            {goalsStatus === 'loading' && <p role="status" className="text-xs text-muted-foreground">Loading goals…</p>}
            {goalsStatus === 'error' && <p role="alert" className="text-xs text-muted-foreground">Goals could not be loaded. The note can still be saved without a goal.</p>}
            {form.participant_name && goalsStatus === 'ready' && goals.length === 0 && <p className="text-xs text-muted-foreground">No goals found for this participant.</p>}
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <Label>Staff involved</Label>
            <div className="flex flex-wrap gap-1.5">
              {staffList.map((s) => (
                <label key={s.id} className={`focus-within:ring-2 focus-within:ring-ring cursor-pointer rounded-full border px-2.5 py-1 text-xs ${form.staff_involved.includes(s.full_name) ? 'border-brand bg-accent text-accent-foreground' : 'border-border'}`}>
                  <input type="checkbox" className="sr-only peer" checked={form.staff_involved.includes(s.full_name)} onChange={() => toggleStaff(s.full_name)} />
                  {s.full_name}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="note-date">Date *</Label><Input id="note-date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="note-time">Time</Label><Input id="note-time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="note-km">Travel (km)</Label><Input id="note-km" type="number" value={form.travel_km} onChange={(e) => set('travel_km', e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="note-location">Travel location</Label><Input id="note-location" value={form.travel_location} onChange={(e) => set('travel_location', e.target.value)} /></div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note-medication">Medication supervised</Label>
            <select id="note-medication" value={form.medication_supervised} onChange={(e) => set('medication_supervised', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select -</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="note-incident">Incident report reference (if raised)</Label><Input id="note-incident" value={form.incident_report} onChange={(e) => set('incident_report', e.target.value)} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label htmlFor="note-body">What happened / note *</Label><Textarea id="note-body" rows={4} value={form.body} onChange={(e) => set('body', e.target.value)} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label htmlFor="note-concerns">Issues or concerns</Label><Textarea id="note-concerns" rows={2} value={form.issues_concerns} onChange={(e) => set('issues_concerns', e.target.value)} /></div>
          <div className="md:col-span-2">
            <ShiftNoteAutoDetectionPanel
              noteText={form.body}
              issuesText={form.issues_concerns}
              participantName={form.participant_name}
              staffName={user?.full_name || form.staff_involved?.[0] || ''}
              entryDate={form.date}
              autoCreateActions={autoCreateActions}
              onAutoCreateActionsChange={setAutoCreateActions}
              autoCreateRisks={autoCreateRisks}
              onAutoCreateRisksChange={setAutoCreateRisks}
            />
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <Label>Upload a copy (stored privately)</Label>
            <Input aria-label="Upload a copy (stored privately)" type="file" multiple onChange={addFiles} className="h-9" />
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <span key={`${f.name}-${i}`} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                    <Paperclip className="h-3 w-3" />{f.name}
                    <button aria-label="Remove attachment" type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <Checkbox checked={managementCopy} onCheckedChange={(v) => { setManagementCopy(Boolean(v)); setSelectedManagers([]); }} />
            Send a note copy to selected management contacts
          </label>
          {managementCopy && <div className="md:col-span-2 rounded-lg border p-3 space-y-2"><p className="text-sm font-medium">Choose recipients</p>{managerLoading ? <p role="status" className="text-xs text-muted-foreground">Loading contacts…</p> : managerOptions.length ? managerOptions.map(manager => { const email = manager.email.trim().toLowerCase(); return <label key={email} className="flex flex-wrap items-center gap-2 text-sm"><Checkbox checked={selectedManagers.includes(email)} onCheckedChange={checked => setSelectedManagers(prev => checked ? [...new Set([...prev, email])] : prev.filter(item => item !== email))} />{manager.name} <span className="text-xs text-muted-foreground">{email}</span></label>; }) : <p role="alert" className="text-xs text-destructive">No management contacts could be confirmed. Turn off the copy or review the directory.</p>}<p className="text-xs text-muted-foreground">The full note will be emailed only to the selected contacts. Confirm they are authorised to receive it.</p></div>}
        </div>
        <div className="mt-4 rounded-lg border border-brand/20 bg-accent/40 p-3 text-xs text-accent-foreground">
          <p className="font-semibold">Writer tips</p>
          <p className="mt-1">{NOTE_TIPS[form.note_type] || NOTE_TIPS['Shift Note']}</p>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          {!readErrors.notes && filtered.length > 0 && (
            <Button variant="outline" onClick={() => exportCsv('shift-notes.csv', filtered.map((n) => ({
              type: n.note_type, participant: n.person_name, shift_type: n.shift_type, date: n.entry_date, time: n.entry_time,
              goal: n.goal, staff: (n.staff_involved || []).join('; '), travel_km: n.travel_km, travel_location: n.travel_location,
              medication_supervised: n.medication_supervised, note: n.body,
            })))}>Export</Button>
          )}
          <Button onClick={save} disabled={saving || loading || Boolean(readErrors.participants)}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <NotebookPen className="h-4 w-4" />}{form.note_type === 'Shift Note' ? 'Record shift note' : `Record ${form.note_type.toLowerCase()}`}</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <select aria-label="Filter by participant" value={filters.participant} onChange={(e) => setFilters({ ...filters, participant: e.target.value })} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All participants</option>
          {participants.map((p) => <option key={p.id} value={p.full_name}>{p.full_name}</option>)}
        </select>
        <select aria-label="Filter by note type" value={filters.note_type} onChange={(e) => setFilters({ ...filters, note_type: e.target.value })} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All note types</option>
          {NOTE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Filter by shift type" value={filters.shift_type} onChange={(e) => setFilters({ ...filters, shift_type: e.target.value })} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All shift types</option>
          {SHIFT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Note lifecycle filter" value={filters.lifecycle} onChange={e => setFilters({ ...filters, lifecycle: e.target.value })} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="active">Active notes</option><option value="archived">Archived notes</option></select>
        <Input aria-label="Notes from date" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="w-auto" />
        <Input aria-label="Notes to date" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="w-auto" />
      </div>

      <div className="space-y-2">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : readErrors.notes ? (
          <p role="alert" className="text-sm text-destructive">Shift notes unavailable. Retry the load.</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notes match these filters.</p>
        ) : filtered.map((n) => {
          const attachments = (() => { try { const files = JSON.parse(n.attachments_json || '[]'); return Array.isArray(files) ? files.filter(a => a && typeof a === 'object') : []; } catch { return []; } })();
          return (
            <div key={n.id} className="rounded-xl border border-border/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">{n.note_type || 'Shift Note'}</Badge>
                  <Badge variant="secondary">{n.person_name}</Badge>
                  {n.shift_type && <Badge variant="outline">{n.shift_type}</Badge>}
                  {n.goal && <Badge variant={n.goal_note_created ? 'secondary' : 'outline'}>Goal: {n.goal}</Badge>}
                  {n.medication_supervised && <Badge variant="outline">Med supervised: {n.medication_supervised}</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{n.entry_date}{n.entry_time ? ` ${n.entry_time}` : ''}</span>
                  {n.lifecycle_status === 'Archived' ? <Badge variant="outline">Archived</Badge> : canArchive && <Button variant="outline" size="sm" disabled={Boolean(archiving)} onClick={() => archive(n)}>{archiving === n.id ? 'Archiving…' : 'Archive'}</Button>}
                </div>
              </div>
              {n.body && <p className="mt-1.5 text-sm text-foreground/80">{n.body}</p>}
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-muted-foreground">
                {(n.staff_involved || []).length > 0 && <span>Staff: {n.staff_involved.join(', ')}</span>}
                {(Number(n.travel_km) > 0 || n.travel_location) && <span>Travel: {n.travel_km || 0} km{n.travel_location ? ` at ${n.travel_location}` : ''}</span>}
                {n.issues_concerns && <span>Issues: {n.issues_concerns}</span>}
                {n.incident_report && <span>Incident: {n.incident_report}</span>}
                {n.goal_note_created && <span className="text-safe">Goal progress note recorded</span>}{n.goal && !n.goal_note_created && <span>Goal progress write not confirmed</span>}
                {n.management_copy && <span>{n.email_sent ? 'Management email confirmed' : 'Management email delivery not confirmed'}</span>}
              </div>
              {attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {attachments.map((a, i) => (
                    <Button key={i} variant="outline" size="sm" onClick={() => openAttachment(a)}><Paperclip className="h-3 w-3" />{a.name}</Button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
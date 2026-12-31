import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ChevronDown, ChevronRight, Download, Loader2, NotebookPen, Paperclip } from 'lucide-react';
import { EMPLOYEE_LOG_TYPES, COMMON_SUBJECTS, loadManagementEmails, openAttachment, exportCsv } from '@/lib/commTypes';
import { useLegacyCommunicationSubmission } from '@/lib/useLegacyCommunicationSubmission';
import { checkedEmailRecipients, communicationSubmissionMessage } from '@/lib/legacyCommunicationSubmission';
import { readScopedRecord } from '@/lib/shiftNoteReviewActions';
import { validatePage } from '@/lib/workflowUiReceipts';
import { useRole } from '@/lib/useRole';
import ContactPicker from './ContactPicker';

export default function EmployeeCommLog({ selfOnly = false } = {}) {
  const { toast } = useToast();
  const { user } = useRole();
  const [staffList, setStaffList] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const { run, busy: saving, held, notice } = useLegacyCommunicationSubmission();
  const [files, setFiles] = useState([]);
  const [sendAdmins, setSendAdmins] = useState(false);
  const [sendManagement, setSendManagement] = useState(false);
  const [otherStaff, setOtherStaff] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [form, setForm] = useState({
    employee_name: '', log_type: EMPLOYEE_LOG_TYPES[0], subject: '', custom_subject: '',
    date: new Date().toISOString().slice(0, 10), time: '', staff_involved: [], body: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [entryPage, staffPage] = await Promise.all([
        base44.entities.CommunicationEntry.filter({ entry_kind: 'Employee Log' }, { sort: '-created_date', limit: 200 }),
        base44.entities.StaffProfile.filter({}, { sort: 'full_name', limit: 300, fields: ['full_name'] }).catch(() => ({ items: [] })),
      ]);
      setItems(entryPage.items || []);
      setStaffList(staffPage.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleStaff = (name) => set('staff_involved', form.staff_involved.includes(name)
    ? form.staff_involved.filter((s) => s !== name)
    : [...form.staff_involved, name]);

  const addFiles = (e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])].slice(0, 5));

  const grouped = EMPLOYEE_LOG_TYPES.map((type) => ({ type, entries: items.filter((i) => (i.log_type || 'General Administration') === type
    && (!selfOnly || i.person_name === (user?.full_name || '') || i.sender_email === (user?.email || '') || (i.staff_involved || []).includes(user?.full_name || ''))) }))
    .filter((g) => g.entries.length > 0);

  const save = async () => {
    const subject = form.subject === 'Other' ? form.custom_subject : form.subject;
    if (!form.employee_name || !subject.trim() || !form.body.trim()) {
      toast({ title: 'Employee, subject and communication are required', variant: 'destructive' });
      return;
    }
    // The legacy administrator checkbox was not connected to a distinct verified
    // recipient directory. Do not silently send to an inferred person or group.
    if (sendAdmins) {
      toast({ title: 'Administrator recipient selection needs review', description: 'Clear this option to record the log without that email copy. The administrator-only route is not independently verified.', variant: 'destructive' });
      return;
    }
    const selected = staffList.filter(s => s.full_name === form.employee_name);
    if (selected.length !== 1) { toast({ title: 'Select a uniquely matched employee', variant: 'destructive' }); return; }
    const result = await run(async ({ scope, verifyScope }) => {
      const page = validatePage(await base44.entities.StaffProfile.filter({ full_name: form.employee_name, tenant_id: scope.tenantId }, { limit: 2, fields: ['id', 'full_name', 'tenant_id'] }));
      await verifyScope();
      if (page.has_more || page.items.length !== 1 || page.items[0].id !== selected[0].id || page.items[0].tenant_id !== scope.tenantId || page.items[0].full_name !== form.employee_name) throw new Error('Employee identity is ambiguous.');
      await readScopedRecord(base44.entities.StaffProfile, selected[0].id, scope, verifyScope, { full_name: form.employee_name });
      const recipients = [];
      if (sendManagement) {
        (await loadManagementEmails()).forEach(m => {
          if (!recipients.some(r => r.email === m.email)) recipients.push({ name: m.name, email: m.email, type: 'Management' });
        });
        if (!recipients.length) throw new Error('No management recipients could be verified.');
      }
      otherStaff.forEach(email => {
        const found = staffContacts().filter(c => c.email === email);
        if (found.length !== 1) throw new Error('Staff recipient is ambiguous.');
        recipients.push({ name: found[0].name || email, email, type: 'Staff' });
      });
      const wantsEmail = sendManagement || otherStaff.length > 0;
      const emails = wantsEmail ? checkedEmailRecipients(recipients.map(r => r.email)) : [];
      const uploaded = [];
      for (const file of files.slice(0, 5)) {
        await verifyScope();
        const res = await base44.integrations.Core.UploadPrivateFile({ file });
        if (!res?.file_uri) throw new Error('Attachment upload could not be confirmed.');
        uploaded.push({ name: file.name, uri: res.file_uri });
      }
      const body = [`Employee: ${form.employee_name}`, `Log type: ${form.log_type}`, `Date: ${form.date} ${form.time || ''}`, `Staff involved: ${form.staff_involved.join(', ') || '-'}`, '', form.body].join('\n');
      return {
        values: {
          entry_kind: 'Employee Log', person_type: 'Employee', person_name: form.employee_name, log_type: form.log_type,
          subject, body: form.body, entry_date: form.date, entry_time: form.time, staff_involved: form.staff_involved,
          attachments_json: JSON.stringify(uploaded), recipients_json: JSON.stringify(recipients),
          management_copy: wantsEmail, module: 'Communications',
        },
        email: wantsEmail ? { recipients: emails, subject: `Employee communication log: ${subject}`, body, date: form.date } : null,
      };
    });
    if (!result) return;
    toast({ title: result.recorded ? 'Communication recorded' : 'Recording unconfirmed', description: communicationSubmissionMessage(result), ...(result.hold || !result.recorded || sendManagement || otherStaff.length || !result.registerConfirmed ? { variant: 'destructive' } : {}) });
    if (result.recorded && !result.hold) {
      setForm({ employee_name: '', log_type: EMPLOYEE_LOG_TYPES[0], subject: '', custom_subject: '', date: new Date().toISOString().slice(0, 10), time: '', staff_involved: [], body: '' });
      setFiles([]); setSendAdmins(false); setSendManagement(false); setOtherStaff([]);
      try { await load(); } catch { toast({ title: 'Log refresh unconfirmed', description: 'The communication record was confirmed; review the log before submitting again.', variant: 'destructive' }); }
    }
  };

  const staffContacts = () => staffList.map((s) => ({ email: s.email, name: s.full_name, type: 'Staff' })).filter((c) => c.email);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/60 bg-card p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><NotebookPen className="h-4 w-4 text-brand" />Employee communication log</div>
        <fieldset disabled={saving || held} className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-1.5">
            <Label>Employee *</Label>
            <select aria-label="Employee" value={form.employee_name} onChange={(e) => set('employee_name', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select employee -</option>
              {staffList.map((s) => <option key={s.id} value={s.full_name}>{s.full_name}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Communication log type</Label>
            <select aria-label="Communication log type" value={form.log_type} onChange={(e) => set('log_type', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              {EMPLOYEE_LOG_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Common subject</Label>
            <select aria-label="Common subject" value={form.subject} onChange={(e) => set('subject', e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">- Select subject -</option>
              {COMMON_SUBJECTS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {form.subject === 'Other' && (
            <div className="grid gap-1.5"><Label>Custom subject *</Label><Input aria-label="Custom subject" value={form.custom_subject} onChange={(e) => set('custom_subject', e.target.value)} /></div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Date *</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></div>
            <div className="grid gap-1.5"><Label>Time</Label><Input aria-label="Time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} /></div>
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <Label>Staff involved</Label>
            <div className="flex flex-wrap gap-1.5">
              {staffList.map((s) => (
                <label key={s.id} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${form.staff_involved.includes(s.full_name) ? 'border-brand bg-accent text-accent-foreground' : 'border-border'}`}>
                  <input type="checkbox" className="hidden" checked={form.staff_involved.includes(s.full_name)} onChange={() => toggleStaff(s.full_name)} />
                  {s.full_name}
                </label>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5 md:col-span-2"><Label>Communication *</Label><Textarea aria-label="Communication" rows={4} value={form.body} onChange={(e) => set('body', e.target.value)} /></div>
          <div className="grid gap-1.5 md:col-span-2">
            <Label>Attachments (stored privately)</Label>
            <Input aria-label="Attachments (stored privately)" type="file" multiple onChange={addFiles} className="h-9" />
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, i) => <span key={i} className="rounded-full border px-2 py-0.5 text-xs"><Paperclip className="mr-1 inline h-3 w-3" />{f.name}</span>)}
              </div>
            )}
          </div>
          <div className="grid gap-2 md:col-span-2">
            <Label>Send a copy to</Label>
            <div className="flex flex-col gap-1.5 text-sm">
              <label className="flex items-center gap-2"><Checkbox checked={sendAdmins} onCheckedChange={(v) => setSendAdmins(Boolean(v))} />Administrators (recipient route requires verification)</label>
              <label className="flex items-center gap-2"><Checkbox checked={sendManagement} onCheckedChange={(v) => setSendManagement(Boolean(v))} />Available management contacts (delivery unverified)</label>
              {staffContacts().length > 0 && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Other staff (email a professional copy):</p>
                  <ContactPicker contacts={staffContacts()} selected={otherStaff} onChange={setOtherStaff} />
                </div>
              )}
            </div>
          </div>
        </fieldset>
        {notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
        {held && <p role="alert" className="mt-2 text-sm text-destructive">This draft is paused. Review the communication log and any email request before reopening the form.</p>}
        <div className="mt-4 flex justify-end">
          <Button onClick={save} disabled={saving || held}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <NotebookPen className="h-4 w-4" />}Log communication</Button>
        </div>
      </div>

      <div className="flex justify-end">
        {items.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => exportCsv('employee-communication-log.csv', items.map((n) => ({
            log_type: n.log_type, employee: n.person_name, subject: n.subject, date: n.entry_date, time: n.entry_time,
            staff: (n.staff_involved || []).join('; '), sender: n.sender_name, communication: n.body,
          })))}><Download className="h-4 w-4" />Export log</Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : grouped.length === 0 ? (
        <p className="text-sm text-muted-foreground">No employee communications logged yet.</p>
      ) : (
        <div className="space-y-2">
          {grouped.map((group) => (
            <div key={group.type} className="rounded-xl border border-border/60">
              <button type="button" className="flex w-full items-center justify-between p-3 text-sm font-semibold" onClick={() => setExpanded({ ...expanded, [group.type]: !expanded[group.type] })}>
                <span className="flex items-center gap-2">{expanded[group.type] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{group.type}<Badge variant="secondary">{group.entries.length}</Badge></span>
              </button>
              {expanded[group.type] && (
                <div className="space-y-2 border-t border-border/60 p-3">
                  {group.entries.map((n) => (
                    <div key={n.id} className="rounded-lg bg-muted/40 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{n.person_name} · {n.subject}</p>
                        <span className="text-xs text-muted-foreground">{[n.entry_date, n.entry_time, n.sender_name].filter(Boolean).join(' · ')}</span>
                      </div>
                      {n.body && <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/80">{n.body}</p>}
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        {(n.staff_involved || []).length > 0 && <span>Staff: {n.staff_involved.join(', ')}</span>}
                        {(n.management_copy || n.send_copy_emails?.length > 0 || n.email_sent) && <span>Email copy requested or marked; delivery not verified</span>}
                      </div>
                      {(() => { try { return (JSON.parse(n.attachments_json || '[]') || []).length > 0; } catch { return false; } })() && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(() => { try { return JSON.parse(n.attachments_json || '[]'); } catch { return []; } })().map((a, i) => (
                            <Button key={i} variant="outline" size="sm" onClick={() => openAttachment(a)}><Paperclip className="h-3 w-3" />{a.name}</Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
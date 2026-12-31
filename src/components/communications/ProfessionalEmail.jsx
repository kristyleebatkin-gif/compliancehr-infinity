import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Mail, Paperclip, X, BookMarked } from 'lucide-react';
import { loadCommContacts, loadManagementEmails } from '@/lib/commTypes';
import { useLegacyCommunicationSubmission } from '@/lib/useLegacyCommunicationSubmission';
import { checkedEmailRecipients, communicationSubmissionMessage } from '@/lib/legacyCommunicationSubmission';
import ContactPicker from './ContactPicker';
import MessageTemplatePicker from './MessageTemplatePicker';

export default function ProfessionalEmail() {
  const { toast } = useToast();
  const [contacts, setContacts] = useState([]);
  const [management, setManagement] = useState([]);
  const [selected, setSelected] = useState([]);
  const [manual, setManual] = useState('');
  const [files, setFiles] = useState([]);
  const { run, busy: sending, held, notice } = useLegacyCommunicationSubmission();
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10), subject: '', attention: '', greeting: 'Greetings,', body: '',
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  const applyTemplate = ({ subject, body }) => {
    setForm((f) => ({ ...f, subject, body }));
    toast({ title: 'Template added', description: 'Review the subject and message before sending.' });
  };

  useEffect(() => {
    (async () => {
      setContacts(await loadCommContacts());
      setManagement(await loadManagementEmails());
    })();
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const groupSelect = (group) => {
    if (group === 'All staff') setSelected(contacts.filter((c) => c.type === 'Staff').map((c) => c.email));
    else if (group === 'Management team') setSelected(management.map((m) => m.email));
    else if (group === 'All participants') setSelected(contacts.filter((c) => c.type === 'Participant').map((c) => c.email));
    else if (group === 'Clear') setSelected([]);
  };

  const addFiles = (e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])].slice(0, 5));

  const send = async () => {
    const recipients = [...new Set([
      ...selected,
      ...manual.split(/[,;]/).map((s) => s.trim()).filter(Boolean),
    ])];
    if (!recipients.length || !form.subject.trim() || !form.body.trim()) {
      toast({ title: 'At least one recipient, a subject and a message are required', variant: 'destructive' });
      return;
    }
    let emails;
    try { emails = checkedEmailRecipients(recipients); }
    catch (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    if (form.subject.trim().length > 200 || form.body.trim().length > 10000 || form.attention.trim().length > 200 || form.greeting.trim().length > 150) {
      toast({ title: 'Review email length limits', variant: 'destructive' }); return;
    }
    const result = await run(async ({ verifyScope }) => {
      const uploaded = [];
      for (const file of files.slice(0, 5)) {
        await verifyScope();
        const res = await base44.integrations.Core.UploadPrivateFile({ file });
        if (!res?.file_uri) throw new Error('Attachment upload could not be confirmed.');
        uploaded.push({ filename: file.name, file_uri: res.file_uri });
      }
      return {
        values: {
          entry_kind: 'Email',
          person_type: 'General',
          subject: form.subject,
          attention: form.attention,
          body: form.body,
          entry_date: form.date,
          entry_time: new Date().toTimeString().slice(0, 5),
          attachments_json: JSON.stringify(uploaded.map(u => ({ name: u.filename, uri: u.file_uri }))),
          recipients_json: JSON.stringify(emails.map(email => ({ email }))),
          module: 'Communications',
        },
        email: { recipients: emails, subject: form.subject, attention: form.attention, greeting: form.greeting, body: form.body, date: form.date, attachments: uploaded },
      };
    });
    if (!result) return;
    toast({ title: result.recorded ? 'Communication recorded' : 'Recording unconfirmed', description: communicationSubmissionMessage(result), variant: 'destructive' });
    if (result.recorded && !result.hold) {
      setForm({ date: new Date().toISOString().slice(0, 10), subject: '', attention: '', greeting: 'Greetings,', body: '' });
      setFiles([]); setSelected([]); setManual('');
    }
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><Mail className="h-4 w-4 text-brand" />Send a professional email</div>
        <Button variant="outline" size="sm" disabled={sending || held} onClick={() => setPickerOpen(true)}><BookMarked className="h-3.5 w-3.5" />Use template</Button>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">Email requests are recorded before dispatch; a returned request does not establish delivery. Group selections use available contacts, not a verified complete directory. Each email is wrapped in the company letterhead: business name and logo header, date, subject, attention line and greeting, then a footer with the administrative team, ABN, contact details, business goal, mission, vision, values, key personnel and a confidentiality disclaimer. Attachments are uploaded to private storage and signed temporarily for mail delivery.</p>
      <fieldset disabled={sending || held} className="grid gap-3 md:grid-cols-2">
        <div className="grid gap-1.5 md:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => groupSelect('All staff')}>Select all staff</Button>
            <Button variant="outline" size="sm" onClick={() => groupSelect('Management team')}>Select management team</Button>
            <Button variant="outline" size="sm" onClick={() => groupSelect('All participants')}>Select all participants</Button>
            {selected.length > 0 && <Button variant="ghost" size="sm" onClick={() => groupSelect('Clear')}>Clear ({selected.length})</Button>}
          </div>
          <Label>Recipients (tick one, several for bulk, or type addresses below)</Label>
          <ContactPicker contacts={contacts} selected={selected} onChange={setSelected} />
          <Input aria-label="...or type extra email addresses, comma separated" placeholder="...or type extra email addresses, comma separated" value={manual} onChange={(e) => setManual(e.target.value)} />
        </div>
        <div className="grid gap-1.5"><Label>Date</Label><Input aria-label="Date" type="date" value={form.date} onChange={set('date')} /></div>
        <div className="grid gap-1.5"><Label>Subject *</Label><Input aria-label="Subject" value={form.subject} onChange={set('subject')} /></div>
        <div className="grid gap-1.5"><Label>Attention line</Label><Input aria-label="Attention line" placeholder="e.g. Ms J Smith, Plan Manager" value={form.attention} onChange={set('attention')} /></div>
        <div className="grid gap-1.5"><Label>Greeting</Label><Input aria-label="Greeting" value={form.greeting} onChange={set('greeting')} /></div>
        <div className="grid gap-1.5 md:col-span-2"><Label>Email body *</Label><Textarea aria-label="Email body" rows={6} value={form.body} onChange={set('body')} /></div>
        <div className="grid gap-1.5 md:col-span-2">
          <Label>Attach documents (up to 5)</Label>
          <Input aria-label="Attach documents (up to 5)" type="file" multiple onChange={addFiles} className="h-9" />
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
      </fieldset>
      {notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
      {held && <p role="alert" className="mt-2 text-sm text-destructive">This draft is paused. Review the communication diary and any email request before reopening the form.</p>}
      <div className="mt-4 flex justify-end">
        <Button onClick={send} disabled={sending || held}>{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}Send email</Button>
      </div>
      <MessageTemplatePicker open={pickerOpen} onOpenChange={setPickerOpen} onSelect={applyTemplate} />
    </div>
  );
}
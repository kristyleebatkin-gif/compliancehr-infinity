import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Megaphone, BookMarked } from 'lucide-react';
import { loadCommContacts, loadManagementEmails } from '@/lib/commTypes';
import { useLegacyCommunicationSubmission } from '@/lib/useLegacyCommunicationSubmission';
import { checkedEmailRecipients, communicationSubmissionMessage } from '@/lib/legacyCommunicationSubmission';
import ContactPicker from './ContactPicker';
import MessageTemplatePicker from './MessageTemplatePicker';

const GROUPS = ['All Staff', 'Management', 'All Participants', 'All Employees', 'Custom'];

export default function BulkMessage() {
  const { toast } = useToast();
  const [contacts, setContacts] = useState([]);
  const [management, setManagement] = useState([]);
  const [audience, setAudience] = useState('All Staff');
  const [custom, setCustom] = useState([]);
  const [form, setForm] = useState({ subject: '', message: '', date: new Date().toISOString().slice(0, 10), time: '' });
  const [emailCopies, setEmailCopies] = useState(false);
  const { run, busy: sending, held, notice } = useLegacyCommunicationSubmission();
  const [pickerOpen, setPickerOpen] = useState(false);

  const applyTemplate = ({ subject, message }) => {
    setForm((f) => ({ ...f, subject, message }));
    toast({ title: 'Template added', description: 'Review the subject and message before sending.' });
  };

  useEffect(() => {
    (async () => {
      setContacts(await loadCommContacts());
      setManagement(await loadManagementEmails());
    })();
  }, []);

  const resolve = () => {
    if (audience === 'All Staff') return contacts.filter((c) => c.type === 'Staff');
    if (audience === 'Management') return management.map((m) => ({ email: m.email, name: m.name, type: 'Management' }));
    if (audience === 'All Participants') return contacts.filter((c) => c.type === 'Participant');
    if (audience === 'All Employees') return contacts.filter((c) => c.type === 'Staff');
    return custom.map((email) => {
      const found = contacts.find((c) => c.email === email);
      return found || { email, name: email, type: 'Manual' };
    });
  };

  const send = async () => {
    const recipients = resolve();
    if (!form.subject.trim() || !form.message.trim() || recipients.length === 0) {
      toast({ title: 'Subject, message and recipients are required', variant: 'destructive' });
      return;
    }
    let emails = [];
    if (emailCopies) {
      try { emails = checkedEmailRecipients(recipients.map(r => r.email)); }
      catch (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    }
    const result = await run(async () => ({
      values: {
        entry_kind: audience === 'Custom' ? 'Message' : 'Broadcast',
        person_type: audience.includes('Participant') ? 'Participant' : 'General',
        subject: form.subject,
        body: form.message,
        entry_date: form.date,
        entry_time: form.time || new Date().toTimeString().slice(0, 5),
        recipients_json: JSON.stringify(recipients.map(r => ({ name: r.name, email: r.email, type: r.type }))),
        module: 'Communications',
      },
      email: emailCopies ? { recipients: emails, subject: form.subject, body: form.message, date: form.date } : null,
    }));
    if (!result) return;
    toast({ title: result.recorded ? 'Communication recorded' : 'Recording unconfirmed', description: communicationSubmissionMessage(result), ...(result.hold || !result.recorded || emailCopies || !result.registerConfirmed ? { variant: 'destructive' } : {}) });
    if (result.recorded && !result.hold) {
      setForm({ subject: '', message: '', date: new Date().toISOString().slice(0, 10), time: '' });
      setCustom([]);
    }
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><Megaphone className="h-4 w-4 text-brand" />Bulk messages</div>
        <Button variant="outline" size="sm" disabled={sending || held} onClick={() => setPickerOpen(true)}><BookMarked className="h-3.5 w-3.5" />Use template</Button>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">Record one message for available group contacts or a hand-picked list, with optional professional email requests (up to 25 unique addresses). Group coverage and recipient delivery are not verified.</p>
      <fieldset disabled={sending || held} className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <Button key={g} size="sm" variant={audience === g ? 'default' : 'outline'} onClick={() => setAudience(g)}>{g}</Button>
          ))}
        </div>
        {audience === 'Custom' && (
          <div className="grid gap-1.5">
            <Label>Recipients</Label>
            <ContactPicker contacts={contacts} selected={custom} onChange={setCustom} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5"><Label>Subject *</Label><Input aria-label="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Date</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Time</Label><Input aria-label="Time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></div>
          </div>
        </div>
        <div className="grid gap-1.5"><Label>Message *</Label><Textarea aria-label="Message" rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={emailCopies} onCheckedChange={(v) => setEmailCopies(Boolean(v))} />
          Also email professional copies of this message to all recipients
        </label>
        <div className="flex justify-end">
          <Button onClick={send} disabled={sending || held}>{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}Send bulk message</Button>
        </div>
      </fieldset>
      {notice && <p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
      {held && <p role="alert" className="mt-2 text-sm text-destructive">This draft is paused. Review the communication diary and any email request before reopening the form.</p>}
      <MessageTemplatePicker open={pickerOpen} onOpenChange={setPickerOpen} onSelect={({ subject, body }) => applyTemplate({ subject, message: body })} />
    </div>
  );
}
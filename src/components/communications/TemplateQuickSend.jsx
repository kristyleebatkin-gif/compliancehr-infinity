import React, { useEffect, useState } from 'react';
import withEmployeeView from '@/components/withEmployeeView';
import EmployeeTemplateSendDialog from '@/components/employee/EmployeeTemplateSendDialog';
export default withEmployeeView(TemplateQuickSend, EmployeeTemplateSendDialog);
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Mail, Send } from 'lucide-react';
import { loadCommContacts } from '@/lib/commTypes';
import { useLegacyCommunicationSubmission } from '@/lib/useLegacyCommunicationSubmission';
import { checkedEmailRecipients, communicationSubmissionMessage } from '@/lib/legacyCommunicationSubmission';
import ContactPicker from './ContactPicker';

function TemplateQuickSend({ open, onOpenChange, subject, body }) {
  const { toast } = useToast();
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState([]);
  const [manual, setManual] = useState('');
  const { run, busy: sending, held, notice } = useLegacyCommunicationSubmission();

  useEffect(() => {
    if (!open) return;
    (async () => {
      setContacts(await loadCommContacts());
    })();
  }, [open]);

  const send = async () => {
    const recipients = [...new Set([
      ...selected,
      ...manual.split(/[,;]/).map((s) => s.trim()).filter(Boolean),
    ])];
    if (!recipients.length || !subject.trim() || !body.trim()) {
      toast({ title: 'At least one recipient is required', variant: 'destructive' });
      return;
    }
    let emails;
    try { emails = checkedEmailRecipients(recipients); }
    catch (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    const date = new Date().toISOString().slice(0, 10);
    const result = await run(async () => ({
      values: {
        entry_kind: 'Email',
        person_type: 'General',
        subject, body,
        entry_date: date,
        entry_time: new Date().toTimeString().slice(0, 5),
        recipients_json: JSON.stringify(emails.map(email => ({ email }))),
        module: 'Communications',
      },
      email: { recipients: emails, subject, body, date },
    }));
    if (!result) return;
    toast({ title: result.recorded ? 'Communication recorded' : 'Recording unconfirmed', description: communicationSubmissionMessage(result), variant: 'destructive' });
    if (result.recorded && !result.hold) { setSelected([]); setManual(''); onOpenChange(false); }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!sending) onOpenChange(value); }}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base"><Send className="h-4 w-4 text-brand" />Send template message</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-xl border border-border/60 bg-muted/40 p-3">
            <p className="text-sm font-medium">{subject}</p>
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-muted-foreground">{body}</p>
          </div>
          <fieldset disabled={sending || held} className="grid gap-1.5">
            <Label>Recipients</Label>
            <ContactPicker contacts={contacts} selected={selected} onChange={setSelected} />
            <Input aria-label="...or type email addresses, comma separated" placeholder="...or type email addresses, comma separated" value={manual} onChange={(e) => setManual(e.target.value)} />
          </fieldset>
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
          {held && <p role="alert" className="text-sm text-destructive">Review the recorded communication and any email request before reopening the form.</p>}
          <div className="flex justify-end">
            <Button onClick={send} disabled={sending || held}>{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}Send email</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
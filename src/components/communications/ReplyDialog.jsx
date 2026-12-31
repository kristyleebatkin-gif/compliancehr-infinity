import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, MessageSquare } from 'lucide-react';
import { useLegacyCommunicationSubmission } from '@/lib/useLegacyCommunicationSubmission';
import { checkedEmailRecipients, communicationSubmissionMessage } from '@/lib/legacyCommunicationSubmission';
import { readScopedRecord } from '@/lib/shiftNoteReviewActions';

export default function ReplyDialog({ entry, open, onOpenChange, onSaved }) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [emailCopy, setEmailCopy] = useState(false);
  const { run, busy: saving, held, notice } = useLegacyCommunicationSubmission();

  const send = async () => {
    if (!text.trim()) return;
    let emails = [];
    if (emailCopy) {
      try { emails = checkedEmailRecipients([entry.sender_email]); }
      catch (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    }
    const result = await run(async ({ scope, verifyScope }) => {
      const source = await readScopedRecord(base44.entities.CommunicationEntry, entry.id, scope, verifyScope, {
        entry_kind: entry.entry_kind, body: entry.body, subject: entry.subject,
        sender_name: entry.sender_name, sender_email: entry.sender_email, person_name: entry.person_name, person_type: entry.person_type,
      });
      const subject = `Re: ${source.subject || source.note_type || source.entry_kind}`;
      return {
        values: {
          entry_kind: 'Message',
          person_type: source.person_type || 'General',
          person_name: source.person_name || '',
          subject, body: text,
          entry_date: new Date().toISOString().slice(0, 10),
          entry_time: new Date().toTimeString().slice(0, 5),
          parent_id: source.id,
          recipients_json: JSON.stringify([{ name: source.sender_name || '', email: source.sender_email || '' }]),
          management_copy: emailCopy,
          module: 'Communications',
        },
        email: emailCopy ? { recipients: emails, subject, body: text } : null,
      };
    });
    if (!result) return;
    toast({ title: result.recorded ? 'Reply recorded' : 'Recording unconfirmed', description: communicationSubmissionMessage(result), ...(result.hold || !result.recorded || emailCopy || !result.registerConfirmed ? { variant: 'destructive' } : {}) });
    if (result.recorded && !result.hold) {
      setText(''); setEmailCopy(false); onOpenChange(false);
      try { await onSaved?.(); } catch { toast({ title: 'Diary refresh unconfirmed', description: 'The reply record was confirmed. Review the diary before submitting again.', variant: 'destructive' }); }
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-brand" />Reply</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">Replying to {entry.sender_name || entry.sender_email || 'sender'} regarding &quot;{entry.subject || entry.note_type || entry.entry_kind}&quot;. The reply is recorded in the communication diary. Recipient delivery is not verified.</p>
        <fieldset disabled={saving || held} className="grid gap-2">
          <div className="grid gap-1.5"><Label>Reply *</Label><Textarea aria-label="Reply" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={emailCopy} onCheckedChange={(v) => setEmailCopy(Boolean(v))} />
            Also email a copy to {entry.sender_name || 'the sender'}
          </label>
        </fieldset>
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {held && <p role="alert" className="text-sm text-destructive">Review the recorded reply and any email request before reopening the form.</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={send} disabled={saving || held || !text.trim()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}Send reply</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
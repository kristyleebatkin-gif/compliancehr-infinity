import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { requestAppEmail, appEmailWarning } from '@/lib/appEmailReceipt';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Mail } from 'lucide-react';
import { format } from 'date-fns';

export default function TaskSendDialog({ open, onOpenChange, task, onSaved }) {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [alertInApp, setAlertInApp] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !task) return;
    setEmail(task.assigned_email || '');
    setMessage(`You have been allocated the task "${task.title}"${task.due_date ? `, due ${format(new Date(task.due_date), 'EEEE d MMMM yyyy')}` : ''}. Priority: ${task.priority}. Status: ${task.status}.${task.notes ? `\n\nDetails: ${task.notes}` : ''}\n\nPlease open the Tasks module to keep it up to date.`);
  }, [open, task]);

  const send = async () => {
    if (!/.+@.+\..+/.test(email)) {
      toast({ title: 'A valid recipient email is required', variant: 'destructive' });
      return;
    }
    setSending(true);
    try {
      const receipt = await requestAppEmail(base44, {
        to: email,
        subject: `Task allocated: ${task.title}${task.due_date ? ` (due ${format(new Date(task.due_date), 'd MMM yyyy')})` : ''}`,
        body: message.slice(0, 5000),
      });
      // The legacy endpoint cannot verify delivery. A separate in-app record is not delivery.
      let notificationRecorded = false;
      if (alertInApp && receipt.kind === 'request-returned-unverified') {
        const notification = await base44.entities.Notification.create({
          type: 'Task Allocation',
          recipient: task.assigned_to || email,
          message: `Task allocated: ${task.title}${task.due_date ? ` (due ${format(new Date(task.due_date), 'd MMM yyyy')})` : ''}`,
          read: false,
          linked_entity_type: 'Task',
          linked_entity_id: task.id,
        });
        if (!notification?.id) throw new Error('In-app notification record not confirmed.');
        notificationRecorded = true;
      }
      if (receipt.kind === 'request-returned-unverified') {
        await base44.entities.TodoTask.update(task.id, { assigned_email: email });
        onSaved();
        onOpenChange(false);
      }
      toast(appEmailWarning(receipt, notificationRecorded ? 'In-app notification record created.' : ''));
    } catch {
      toast({ title: 'Task follow-up incomplete', description: 'Check the task and notification records. Email delivery may be unconfirmed; do not resend blindly.', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Send task — {task?.title}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5"><Label>Send to (email)</Label><Input aria-label="Send to (email)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></div>
          <div className="grid gap-1.5"><Label>Message</Label><Textarea aria-label="Message" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={alertInApp} onCheckedChange={(v) => setAlertInApp(Boolean(v))} />
            Also alert the assignee in-app
          </label>
          <Button onClick={send} disabled={sending}>{sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}Send task</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import EmployeePersonnelPicker from '@/components/employee/EmployeePersonnelPicker';
import MessageTemplatePicker from '@/components/communications/MessageTemplatePicker';
import { useRole } from '@/lib/useRole';
import { actorScope, requireSameActor, confirmEmployeeMessage, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';
export default function EmployeeMessageForm(props) {
  const { user } = useRole();
  const scope = actorScope(user);
  if (!scope) return <p role="alert" className="text-sm text-destructive">An active, approved workspace is required to send a message.</p>;
  return <ScopedEmployeeMessageForm key={JSON.stringify(scope)} {...props} scope={scope} />;
}
function ScopedEmployeeMessageForm({ scope, mode = 'message', initialSubject = '', initialBody = '', replyTo, onSaved }) {
  const client = useQueryClient();
  const [subject, setSubject] = useState(initialSubject || (replyTo ? `Re: ${replyTo.subject || 'Message'}` : ''));
  const [body, setBody] = useState(initialBody);
  const [recipients, setRecipients] = useState([]);
  const [singleEmail, setSingleEmail] = useState('');
  const [emailCopy, setEmailCopy] = useState(mode === 'email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [templates, setTemplates] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const locked = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (locked.current || uncertain) return;
    locked.current = true; setBusy(true); setError(''); setResult('');
    let attempted = false;
    try {
      await requireSameActor(base44, scope);
      if (!active.current) return;
      const draft = {
        action: replyTo ? 'reply' : mode === 'video' ? 'video' : 'message', subject, body,
        recipients: mode === 'email' && singleEmail.trim() ? [singleEmail.trim()] : recipients,
        emailCopy: !replyTo && emailCopy, emailMode: mode === 'email', replyTo,
      };
      attempted = true;
      const confirmation = await confirmEmployeeMessage(base44, scope, draft);
      await requireSameActor(base44, scope);
      if (!active.current) return;
      const savedText = mode === 'video' ? 'Video invitation recorded in your sent messages.' : 'Message recorded in your sent messages.';
      setResult(savedText + (confirmation.emailRequested
        ? (confirmation.emailFailureReported ? ' An email-copy failure was reported. Delivery is not verified.' : ' Email copies were requested. Delivery is not verified.')
        : ' Recipient delivery is not verified.'));
      setBody(''); setSubject(''); setRecipients([]); setSingleEmail('');
      try {
        await client.invalidateQueries({ queryKey: ['employee-communications', scope.id] });
        await requireSameActor(base44, scope);
        if (active.current) await onSaved?.(confirmation.record);
      } catch {
        if (active.current) setResult(savedText + ' The list could not be refreshed. Check your sent messages; do not resend this message.');
      }
    } catch {
      if (active.current) {
        setUncertain(attempted);
        setError(attempted ? UNCONFIRMED_WRITE : 'The active workspace could not be verified. Your draft is retained.');
      }
    } finally {
      locked.current = false; if (active.current) setBusy(false);
    }
  };
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
    <h3 className="text-sm font-semibold">{replyTo ? `Reply to ${replyTo.sender_name || replyTo.sender_email}` : mode === 'video' ? 'Invite key personnel to a video call' : mode === 'email' ? 'Send email' : 'Bulk message key personnel'}</h3>
    <fieldset disabled={busy} className="space-y-3">
    {!replyTo && <EmployeePersonnelPicker selected={recipients} onChange={(value) => { setRecipients(value); setSingleEmail(''); }} />}
    {mode === 'email' && !replyTo && <label className="block text-sm">Or email one known app user or saved contact<Input type="email" value={singleEmail} onChange={(event) => { setSingleEmail(event.target.value); setRecipients([]); setEmailCopy(true); }} placeholder="Single recipient email" /></label>}
    <label className="block text-sm">Subject<Input required maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
    <label className="block text-sm">{mode === 'video' ? 'Invitation message' : 'Message'}<Textarea required={mode !== 'video'} maxLength={10000} value={body} onChange={(event) => setBody(event.target.value)} /></label>
    {!replyTo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={emailCopy} onChange={(event) => setEmailCopy(event.target.checked)} />Also send email copies</label>}
    {!replyTo && <p className="text-xs text-muted-foreground">External email copies depend on the app’s email setup. A saved record does not confirm recipient delivery.</p>}
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {uncertain && <p className="text-xs text-muted-foreground">Sending is paused for this draft. Check your sent messages before opening a new form.</p>}{result && <p role="status" className="text-sm">{result}</p>}
    <div className="flex flex-wrap gap-2"><Button variant="outline" type="button" disabled={busy || uncertain} onClick={() => setTemplates(true)}>Use template</Button><Button variant="outline" type="submit" disabled={busy || uncertain || (!replyTo && !recipients.length && !singleEmail.trim())}>{busy ? 'Saving…' : mode === 'video' ? 'Create invitation' : 'Send message'}</Button></div>
    <MessageTemplatePicker open={templates} onOpenChange={setTemplates} onSelect={(template) => { setSubject(template.subject); setBody(template.body); }} />
  </form>;
}
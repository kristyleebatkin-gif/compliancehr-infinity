import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { actorScope, sameActor } from '@/lib/workflowUiReceipts';
import { parseCommunicationAttachments, confirmCommunicationAttachment } from '@/lib/communicationAttachmentAccess';
import { Button } from '@/components/ui/button';
import { Paperclip } from 'lucide-react';

export default function CommunicationAttachments({ record, buttonClassName = '' }) {
  const { user } = useRole();
  const scope = actorScope(user);
  const current = useRef(null);
  current.current = { scope, id: record?.id, tenant: record?.tenant_id, json: record?.attachments_json };
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const lock = useRef(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  const attachments = parseCommunicationAttachments(record?.attachments_json);
  const allowed = !!scope && record?.tenant_id === scope.tenantId;
  if (!allowed) return record?.attachments_json ? <p role="alert" className="text-xs text-muted-foreground">Attachment workspace could not be confirmed.</p> : null;
  const keyMatches = captured => active.current && sameActor(captured.scope,current.current.scope) &&
    captured.id === current.current.id && captured.tenant === current.current.tenant && captured.json === current.current.json;
  const open = async attachment => {
    if (lock.current || !allowed) return;
    const captured = current.current;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const url = await confirmCommunicationAttachment({client:base44,scope:captured.scope,
        currentScope:()=>keyMatches(captured)?current.current.scope:null,record,attachment});
      if (!keyMatches(captured)) return;
      // Open only the validated result; no untrusted direct link or opener.
      window.open(url,'_blank','noopener,noreferrer');
      setNotice({captured,message:'Secure link requested. If no tab opened, check your browser popup settings.'});
    } catch {
      if (keyMatches(captured)) setNotice({captured,message:'Attachment access could not be confirmed. Review the source record and your workspace.'});
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  };
  if (!attachments.unavailable && !attachments.items.length) return null;
  return <div className="mt-2 space-y-1">
    {attachments.unavailable ? <p role="alert" className="text-xs text-muted-foreground">Attachments unavailable or private reference unconfirmed. Review the source record.</p> :
      <div className="flex flex-wrap gap-2">{attachments.items.map(attachment =>
        <Button key={attachment.uri} disabled={busy} variant="outline" size="sm" className={buttonClassName} onClick={()=>open(attachment)}><Paperclip className="h-3 w-3"/>{attachment.name}</Button>)}</div>}
    {notice && keyMatches(notice.captured) && <p role="status" className="text-xs text-muted-foreground">{notice.message}</p>}
  </div>;
}

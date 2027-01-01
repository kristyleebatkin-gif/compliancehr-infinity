import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import EmployeeCommunicationList from '@/components/employee/EmployeeCommunicationList';
import EmployeeNoteDetails from '@/components/employee/EmployeeNoteDetails';
import { useRole } from '@/lib/useRole';
import { GOAL_LINK_HOLD, noteGoalFree } from '@/lib/goalLineageHold';
import { actorScope, requireSameActor, confirmEmployeeNote, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';

export default function EmployeeCommunicationNotes({ employeeLog = false }) {
  const { user } = useRole();
  const scope = actorScope(user);
  if (!scope) return <p role="alert">Your approved workspace could not be verified.</p>;
  return <ScopedNotes key={JSON.stringify([scope.id, scope.tenantId, scope.role, employeeLog])} scope={scope} employeeLog={employeeLog} />;
}
function ScopedNotes({ employeeLog, scope }) {
  const client = useQueryClient();
  const participantId='', participantName='';
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' }));
  const [files, setFiles] = useState([]);
  const [details, setDetails] = useState({});
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const uncertain = useRef(false);
  const fileInput = useRef(null);
  const [locked, setLocked] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const save = async (event) => {
    event.preventDefault();
    if (inFlight.current || uncertain.current || !body.trim()) return;
    if(!noteGoalFree({goal_id:details.goal_id,participantId,employeeOwnOnly:true})){setError(GOAL_LINK_HOLD);return;}
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    let attempted = false;
    try {
      await requireSameActor(base44, scope);
      if (!mounted.current) return;
      const attachments = [];
      for (const file of files) {
        await requireSameActor(base44, scope);
        if (!mounted.current) return;
        attempted = true;
        const uploaded = await base44.integrations.Core.UploadPrivateFile({ file });
        if (typeof uploaded?.file_uri !== 'string' || !uploaded.file_uri) throw new Error(UNCONFIRMED_WRITE);
        attachments.push({ name: file.name, uri: uploaded.file_uri });
      }
      await requireSameActor(base44, scope);
      if (!mounted.current) return;
      attempted = true;
      const receipt = await confirmEmployeeNote(base44, scope, {
        participantId, participantName, kind: employeeLog ? 'Employee Log' : 'Shift Note', subject, body, date, attachments, details,
      });
      if (!mounted.current) return;
      setSubject(''); setBody(''); setFiles([]); setDetails({});
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Note saved and checked in your sent records.' +
        ' No participant goal linkage was requested.' +
        (receipt.warningReported ? ' A related operation reported a warning; review the registers.' : '') +
        ' No automatic risk or task creation was attempted here.');
      try {
        await client.invalidateQueries({ queryKey: ['employee-communications'] });
        await client.invalidateQueries({ queryKey: ['employee-note-goals'] });
      } catch {
        if (mounted.current) setNotice(current => current + ' The list could not be refreshed.');
      }
    } catch {
      if (attempted) { uncertain.current = true; if (mounted.current) setLocked(true); }
      if (mounted.current) setError(attempted ? UNCONFIRMED_WRITE + ' Automatic retry is disabled in this form.' : 'Workspace or note details could not be verified.');
    } finally {
      inFlight.current = false; if (mounted.current) setBusy(false);
    }
  };
  return <section className="space-y-4">
    {!employeeLog&&<p role="status" className="text-sm text-muted-foreground">{GOAL_LINK_HOLD} Your own unlinked shift notes remain available. Do not use this personal log as a participant care record.</p>}
    <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-card p-4"><fieldset disabled={busy || locked} className="space-y-3"><h3 className="text-sm font-extrabold">{employeeLog ? 'Add to my employee log' : 'Enter Shift Notes'}</h3>
      <label className="block text-sm">Subject<Input maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
      <label className="block text-sm">Date<Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <EmployeeNoteDetails value={details} onChange={setDetails} employeeLog={employeeLog} />
      <label className="block text-sm">Note<Textarea required maxLength={10000} rows={5} value={body} onChange={(event) => setBody(event.target.value)} /></label>
      <label className="block text-sm">Attachments (stored privately)<Input ref={fileInput} type="file" multiple onChange={(event) => { const selected = Array.from(event.target.files || []); if (selected.length > 5) { setError('Choose up to five attachments.'); setFiles([]); event.target.value = ''; } else { setFiles(selected); setError(''); } }} /></label>
      </fieldset>
      {notice && <p role="status" className="rounded-lg border bg-muted/30 p-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy || locked || !body.trim()}>{busy ? 'Saving…' : 'Save note'}</Button>
    </form>
    <EmployeeCommunicationList view={employeeLog ? 'employee-log' : 'shift-notes'} participantId={participantId} />
  </section>;
}

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import EmployeeParticipantSelect from '@/components/employee/EmployeeParticipantSelect';
import EmployeeCommunicationList from '@/components/employee/EmployeeCommunicationList';
import EmployeeNoteDetails from '@/components/employee/EmployeeNoteDetails';
import ShiftNoteAutoDetectionPanel, { processShiftNoteAutoTriggersOnSave } from '@/components/communications/ShiftNoteAutoDetectionPanel';
export default function EmployeeCommunicationNotes({ employeeLog = false }) {
  const client = useQueryClient();
  const [participantId, setParticipantId] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' }));
  const [files, setFiles] = useState([]);
  const [details, setDetails] = useState({});
  const [autoCreateActions, setAutoCreateActions] = useState(false);
  const [autoCreateRisks, setAutoCreateRisks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    let savedRecord;
    try {
      const attachments = await Promise.all(files.map(async (file) => {
        const uploaded = await base44.integrations.Core.UploadPrivateFile({ file });
        if (!uploaded?.file_uri) throw new Error('Attachment upload was not confirmed.');
        return { name: file.name, uri: uploaded.file_uri };
      }));
      const response = await base44.functions.invoke('employeeCommunications', { action: 'note', participant_id: participantId, values: { ...details, kind: employeeLog ? 'Employee Log' : 'Shift Note', subject, body, date, attachments } });
      savedRecord = response?.data?.record;
      if (!savedRecord?.id) throw new Error('Note write not confirmed. Check the diary before retrying.');
      const warnings = [...(response.data.warnings || [])];
      if (!employeeLog && savedRecord.person_type === 'Participant') {
        const result = await processShiftNoteAutoTriggersOnSave({
          noteId: savedRecord.id, noteText: body, issuesText: details?.issues_concerns || '',
          participantName: savedRecord.person_name, staffName: savedRecord.sender_name || '', entryDate: date,
          autoCreateActions, autoCreateRisks,
        });
        warnings.push(...result.failures);
      }
      setNotice(warnings.length ? 'Note saved. ' + warnings.join(' · ') : 'Note saved.');
    } catch (failure) {
      if (savedRecord?.id) setNotice('Note saved; a related follow-up was not confirmed. Review the saved note before retrying.');
      else setError(failure.response?.data?.error || failure.message);
    } finally {
      if (savedRecord?.id) {
        setSubject(''); setBody(''); setFiles([]); setDetails({}); setAutoCreateActions(false); setAutoCreateRisks(false);
        await client.invalidateQueries({ queryKey: ['employee-communications'] });
        await client.invalidateQueries({ queryKey: ['employee-note-goals'] });
      }
      setBusy(false);
    }
  };
  return <section className="space-y-4">
    {!employeeLog && <><EmployeeParticipantSelect value={participantId} onChange={(value, participant) => { setParticipantId(value); setParticipantName(participant?.full_name || ''); setAutoCreateActions(false); setAutoCreateRisks(false); setDetails((current) => ({ ...current, goal_id: '' })); }} /><p className="text-xs text-muted-foreground">No participant selected: your own notes. Select any approved participant to view and add their shift notes.</p></>}
    <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-card p-4"><h3 className="text-sm font-extrabold">{employeeLog ? 'Add to my employee log' : 'Enter Shift Notes'}</h3>
      <label className="block text-sm">Subject<Input maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
      <label className="block text-sm">Date<Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <EmployeeNoteDetails value={details} onChange={setDetails} participantId={participantId} employeeLog={employeeLog} />
      <label className="block text-sm">Note<Textarea required maxLength={10000} rows={5} value={body} onChange={(event) => setBody(event.target.value)} /></label>
      {!employeeLog && participantId && <ShiftNoteAutoDetectionPanel
        noteText={body}
        issuesText={details?.issues_concerns || ''}
        participantName={participantName}
        entryDate={date}
        autoCreateActions={autoCreateActions}
        onAutoCreateActionsChange={setAutoCreateActions}
        autoCreateRisks={autoCreateRisks}
        onAutoCreateRisksChange={setAutoCreateRisks}
      />}
      <label className="block text-sm">Attachments (stored privately)<Input type="file" multiple onChange={(event) => { const selected = Array.from(event.target.files || []); if (selected.length > 5) { setError('Choose up to five attachments.'); setFiles([]); event.target.value = ''; } else { setFiles(selected); setError(''); } }} /></label>
      {notice && <p role="status" className="rounded-lg border bg-muted/30 p-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy || !body.trim()}>{busy ? 'Saving…' : 'Save note'}</Button>
    </form>
    <EmployeeCommunicationList view={employeeLog ? 'employee-log' : 'shift-notes'} participantId={participantId} />
  </section>;
}
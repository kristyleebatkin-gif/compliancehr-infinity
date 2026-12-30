import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useRole } from '@/lib/useRole';
import { actorScope } from '@/lib/workflowUiReceipts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { reviewRecordSignals } from '@/lib/recordIntelligenceReview';
import { GitBranch, ShieldAlert, FileText, PhoneCall, Lock, ArrowRight } from 'lucide-react';

export const UNIVERSAL_28_RECORD_TYPES = [
  'Shift Notes',
  'Progress Notes',
  'Service Notes',
  'Case Notes',
  'Communications',
  'Phone Calls',
  'Meeting Notes',
  'Family Contact Notes',
  'Support Coordinator Notes',
  'Allied Health Notes',
  'Emails',
  'SMS Records',
  'Audit Records',
  'Assessments',
  'Reviews',
  'Incident Reports',
  'Risk Assessments',
  'Complaints',
  'Feedback',
  'Service Agreements',
  'Consents',
  'Goals',
  'Vehicle Checks',
  'Medication Records',
  'Emergency Reviews',
  'Fire Drill Records',
  'Uploaded Documents',
  'Attachments',
];

export const EXTRACTION_18_SIGNALS = [
  { id: 'risks', label: '1. Risks', keywords: ['risk', 'hazard', 'fall', 'slip', 'unsafe', 'choke', 'injury'], routeTo: 'Risk Register + Participant Risk Profile + Review Task' },
  { id: 'concerns', label: '2. Concerns', keywords: ['concern', 'worried', 'anxious', 'distress', 'upset'], routeTo: 'Issue/Concern Register + Team Leader Notification' },
  { id: 'issues', label: '3. Issues', keywords: ['issue', 'barrier', 'problem', 'delay', 'broken', 'defect'], routeTo: 'Quality & Improvement Register + Action Task' },
  { id: 'incidents', label: '4. Incidents', keywords: ['incident', 'accident', 'hospital', 'ambulance', 'aggression', 'error', 'bruise'], routeTo: 'Incident reporting and management review' },
  { id: 'safeguarding', label: '5. Safeguarding Events', keywords: ['safeguard', 'abuse', 'neglect', 'restrictive', 'unexplained', 'sirs'], routeTo: 'Safeguarding and applicable reporting assessment' },
  { id: 'actions', label: '6. Actions', keywords: ['action', 'follow up', 'follow-up', 'arrange', 'contact', 'schedule'], routeTo: 'Action Register + Assigned Owner & Due Date' },
  { id: 'tasks', label: '7. Tasks', keywords: ['task', 'todo', 'to-do', 'complete', 'check', 'book'], routeTo: 'Shared To-Do Board + Staff Reminder' },
  { id: 'goal_progress', label: '8. Goal Progress', keywords: ['goal', 'progress', 'practised', 'independent', 'skill', 'participated'], routeTo: 'Participant Goal Tracker + Outcome Dashboard' },
  { id: 'goal_achievement', label: '9. Goal Achievement', keywords: ['achieved', 'completed goal', 'mastered', 'milestone'], routeTo: 'Goal Achievement Register + 90-Day Review' },
  { id: 'health_changes', label: '10. Health Changes', keywords: ['health', 'gp', 'doctor', 'pain', 'fever', 'cough', 'clinical', 'diet'], routeTo: 'Participant Clinical Profile + Allied Health Review' },
  { id: 'medication_changes', label: '11. Medication Changes', keywords: ['medication', 'meds', 'prn', 'dose', 'script', 'pharmacy', 'blister'], routeTo: 'Verified medication records and qualified review' },
  { id: 'behaviour_changes', label: '12. Behaviour Changes', keywords: ['behaviour', 'behavior', 'agitated', 'withdrawn', 'trigger', 'bsp'], routeTo: 'Behaviour Support Plan + Practitioner Review' },
  { id: 'environmental_changes', label: '13. Environmental Changes', keywords: ['environment', 'home', 'hoist', 'wheelchair', 'smoke alarm', 'lighting'], routeTo: 'Home Risk Assessment + Asset Register' },
  { id: 'comm_records', label: '14. Communication Records', keywords: ['called', 'emailed', 'sms', 'spoke', 'discussed', 'meeting'], routeTo: 'Communication Register + Timeline' },
  { id: 'support_changes', label: '15. Support Changes', keywords: ['roster', 'hours', 'funding', 'ratio', 'support change', 'schedule change'], routeTo: 'Service Agreement + Roster & Funding Review' },
  { id: 'family_updates', label: '16. Family Updates', keywords: ['family', 'mother', 'father', 'guardian', 'nominee', 'carer'], routeTo: 'Family Contact Log + Participant Timeline' },
  { id: 'review_requirements', label: '17. Review Requirements', keywords: ['review', 'reassess', 'audit', 'due', 'renewal'], routeTo: 'Review due board and configured reminders' },
  { id: 'escalation_requirements', label: '18. Escalation Requirements', keywords: ['urgent', 'critical', 'immediate', 'escalate', 'manager', 'emergency'], routeTo: 'Existing emergency and escalation procedure' },
];

export const COMM_8_CHANNELS = [
  'Phone Call',
  'Email',
  'SMS',
  'Meeting',
  'Family Discussion',
  'Guardian Discussion',
  'Support Coordinator Discussion',
  'Allied Health Discussion',
];

export const DOC_HUB_11_CATEGORIES = [
  '1. Communications',
  '2. Calls',
  '3. Messages',
  '4. Notes',
  '5. Goals',
  '6. Risks',
  '7. Incidents',
  '8. Reviews',
  '9. Service Delivery',
  '10. Compliance',
  '11. Audits',
];

export const EXPORT_7_SCOPES = [
  'Profiles',
  'Communication History',
  'Goal Progress',
  'Risk Registers',
  'Incident Histories',
  'Service Records',
  'Audit Evidence Packs',
];

const RECORD_FIELDS = [
  ['participant_name', 'Participant context'],
  ['employee_name', 'Worker / author context'],
  ['service_type', 'Service context'],
  ['subject', 'Subject'],
  ['owner', 'Suggested follow-up owner'],
  ['due_date', 'Suggested due date', 'date'],
];
const CALL_FIELDS = [
  ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['caller', 'Caller'], ['receiver', 'Receiver'],
  ['participant_name', 'Participant context'], ['employee_name', 'Worker context'],
  ['service_linked', 'Service context'], ['review_linked', 'Review context'], ['risk_linked', 'Risk context'],
  ['subject', 'Subject'], ['outcome', 'Outcome'], ['actions', 'Follow-up actions'],
];
const EMPTY_RECORD = { record_type: 'Shift Notes', comm_channel: 'Phone Call', participant_name: '', employee_name: '', service_type: '', subject: '', content: '', owner: '', due_date: '' };
const EMPTY_CALL = { channel: 'Phone Call', date: '', time: '', caller: '', receiver: '', participant_name: '', employee_name: '', service_linked: '', review_linked: '', risk_linked: '', subject: '', summary: '', outcome: '', actions: '' };
const RECORD_LINKS = [
  { key: 'communications', to: '/communications', label: 'Communications & shift notes' },
  { key: 'incidents', to: '/incidents/submit', label: 'Report an actual incident' },
  { key: 'risks', to: '/risks/submit', label: 'Submit a risk' },
  { key: 'goals', to: '/goals', label: 'Goal progress' },
  { key: 'rostering', to: '/rostering', label: 'Rostering & vehicle checks' },
  { key: 'documents', to: '/documents', label: 'Document Hub' },
];

function Field({ id, field, label, type = 'text', form, setForm }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs font-semibold">{label}</Label><Input id={id} type={type} value={form[field]} onChange={event => setForm(prev => ({ ...prev, [field]: event.target.value }))} /></div>;
}

/**
 * Containment of legacy F-02 universal routing: keep the existing catalogue and
 * review surface, but never auto-create, approve, link, upload, export or mark
 * records from a keyword match. Use the existing permission-gated registers.
 * New durable source-linked review queues belong to CR-GEM-10, not this preview.
 */
export default function UniversalRecordIntelligenceRoutingSuite() {
  const { user, can } = useRole();
  const scope = actorScope(user);
  if (!scope) return <p role="alert" className="text-sm text-muted-foreground">An active, approved workspace is required for record review.</p>;
  return <RecordReviewPreview key={JSON.stringify(scope)} can={can} />;
}

function RecordReviewPreview({ can }) {
  const [activeTab, setActiveTab] = useState('analyzer');
  const [recordForm, setRecordForm] = useState({ ...EMPTY_RECORD });
  const [callForm, setCallForm] = useState({ ...EMPTY_CALL });
  const [reviewed, setReviewed] = useState(false);
  const detectedSignals = useMemo(() => reviewRecordSignals(EXTRACTION_18_SIGNALS, recordForm.subject, recordForm.content), [recordForm.subject, recordForm.content]);
  const activeSignalsCount = detectedSignals.filter(signal => signal.detected).length;
  const links = RECORD_LINKS.filter(link => can(link.key));
  const changeRecord = updater => { setReviewed(false); setRecordForm(updater); };
  return (
    <section aria-label="Universal record intelligence review" className="rounded-2xl border-2 border-[#0A2B6D] bg-card p-4 shadow-md space-y-4">
      <div className="rounded-xl bg-gradient-to-r from-[#0A2B6D] via-[#28368A] to-[#5A00D6] p-4 text-white">
        <div className="flex items-center gap-2"><GitBranch className="h-5 w-5" /><h2 className="text-lg font-bold">Universal Record Intelligence</h2></div>
        <p className="mt-2 text-sm">Review text for possible follow-ups across 28 record types and 18 keyword categories.</p>
        <div className="mt-2 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Review only · no automatic writes or exports</div>
      </div>

      <div className="rounded-lg border border-amber-400/50 bg-amber-500/5 p-3 text-sm space-y-1">
        <p className="font-semibold">Drafts in this tool are not saved or submitted.</p>
        <p>Keyword matches are suggestions, not incident classifications, clinical assessments, consent verification or proof of completed actions. No match does not establish safety. For actual incidents or urgent concerns, use your established reporting and escalation procedure immediately; do not wait for this review.</p>
        <p>Use the relevant register to record and confirm the information. Do not paste unnecessary identifying or sensitive details into this preview.</p>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Record intelligence sections">
        {[
          ['analyzer','Note & document review'], ['calls-comms','Call draft'],
          ['routing-matrix','Destination directory'], ['export-security','Exports & privacy'],
        ].map(([id, label]) => <Button key={id} size="sm" variant={activeTab === id ? 'default' : 'outline'} onClick={() => setActiveTab(id)}>{label}</Button>)}
      </div>

      {activeTab === 'analyzer' && <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-3 rounded-xl border p-4">
          <h3 className="font-semibold">Review a draft record</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="uri-type">Record type</Label><select id="uri-type" className="w-full rounded-md border bg-background px-2 py-2 text-sm" value={recordForm.record_type} onChange={e => changeRecord(p => ({ ...p, record_type: e.target.value }))}>{UNIVERSAL_28_RECORD_TYPES.map(type => <option key={type}>{type}</option>)}</select></div>
            <div className="space-y-1"><Label htmlFor="uri-channel">Channel</Label><select id="uri-channel" className="w-full rounded-md border bg-background px-2 py-2 text-sm" value={recordForm.comm_channel} onChange={e => changeRecord(p => ({ ...p, comm_channel: e.target.value }))}>{COMM_8_CHANNELS.map(channel => <option key={channel}>{channel}</option>)}</select></div>
            {RECORD_FIELDS.map(([field, label, type]) => <Field key={field} id={'uri-record-'+field} field={field} label={label} type={type} form={recordForm} setForm={changeRecord} />)}
          </div>
          <div className="space-y-1"><Label htmlFor="uri-narrative">Narrative to review</Label><Textarea id="uri-narrative" rows={6} value={recordForm.content} onChange={e => changeRecord(p => ({ ...p, content: e.target.value }))} placeholder="Enter the relevant passage to review. Do not include more personal information than necessary." /></div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!recordForm.content.trim()} onClick={() => setReviewed(true)}>Review keyword matches</Button>
            <Button size="sm" variant="outline" onClick={() => changeRecord(() => ({ ...EMPTY_RECORD }))}>Clear preview</Button>
            {can('incidents') && <Button size="sm" variant="destructive" asChild><Link to="/incidents/submit"><ShieldAlert className="mr-1 h-4 w-4" /> Report an actual incident</Link></Button>}
          </div>
          {reviewed && <p role="status" className="text-sm font-medium">{activeSignalsCount} possible keyword categories reviewed in this preview. No record or follow-up has been saved, sent or linked.</p>}
        </div>
        <div className="lg:col-span-5 rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Possible review signals</h3><Badge variant="outline">{activeSignalsCount} / 18 matches</Badge></div>
          <div className="grid gap-2 sm:grid-cols-2">
            {detectedSignals.map(signal => <div key={signal.id} className={'rounded-md border p-2 space-y-1 '+(signal.detected ? 'border-blue-500 bg-blue-500/5' : 'opacity-75')}>
              <div className="text-xs font-semibold">{signal.label}</div>
              <Badge variant={signal.detected ? 'secondary' : 'outline'}>{signal.detected ? 'Review suggested' : 'No keyword match'}</Badge>
              {signal.detected && <p className="text-xs text-muted-foreground">Matched: {signal.matches.join(', ')}</p>}
              <p className="text-xs text-muted-foreground">Possible destination: {signal.routeTo}</p>
            </div>)}
          </div>
        </div>
      </div>}

      {activeTab === 'calls-comms' && <div className="rounded-xl border p-4 space-y-3">
        <h3 className="flex items-center gap-2 font-semibold"><PhoneCall className="h-4 w-4" /> Call or communication draft</h3>
        <p className="text-sm text-muted-foreground">Context fields are draft text, not verified identities, links, outcomes or approvals. Enter the completed record in Communications.</p>
        <div className="flex flex-wrap gap-2">{COMM_8_CHANNELS.map(channel => <Button key={channel} size="sm" variant={callForm.channel === channel ? 'default' : 'outline'} onClick={() => setCallForm(p => ({ ...p, channel }))}>{channel}</Button>)}</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{CALL_FIELDS.map(([field,label,type]) => <Field key={field} id={'uri-call-'+field} field={field} label={label} type={type} form={callForm} setForm={setCallForm} />)}</div>
        <Label htmlFor="uri-call-summary">Discussion summary</Label><Textarea id="uri-call-summary" rows={4} value={callForm.summary} onChange={e => setCallForm(p => ({ ...p, summary: e.target.value }))} />
        <div className="flex flex-wrap gap-2">
          {can('communications') && <Button size="sm" asChild><Link to="/communications">Open Communications <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>}
          <Button size="sm" variant="outline" onClick={() => setCallForm({ ...EMPTY_CALL })}>Clear draft</Button>
        </div>
        <p className="text-xs text-muted-foreground">Opening another workspace does not transfer or save this draft.</p>
      </div>}

      {activeTab === 'routing-matrix' && <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border p-4 space-y-3"><h3 className="font-semibold">Available register destinations</h3>
          <p className="text-sm text-muted-foreground">Open the appropriate authorised workspace and verify each outcome there; nothing is automatically routed from this preview.</p>
          <div className="flex flex-wrap gap-2">{links.map(link => <Button key={link.key} variant="outline" size="sm" asChild><Link to={link.to}>{link.label}<ArrowRight className="ml-1 h-3.5 w-3.5" /></Link></Button>)}</div>
          {!links.length && <p className="text-sm text-muted-foreground">No register destinations are available for your current role.</p>}
        </div>
        <div className="rounded-xl border p-4 space-y-3"><h3 className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4" /> Document category reference</h3><p className="text-sm text-muted-foreground">Use the Document Hub for authorised upload, versioning and approval. This list does not represent filed records.</p><div className="flex flex-wrap gap-2">{DOC_HUB_11_CATEGORIES.map(category => <Badge variant="outline" key={category}>{category}</Badge>)}</div></div>
      </div>}

      {activeTab === 'export-security' && <div className="rounded-xl border p-4 space-y-3">
        <h3 className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> Export and privacy</h3>
        <p className="text-sm">Universal cross-register exports and private-file uploads are not available from this preview until source links, permissions and individual receipts are verified. Drafts and historic register rows are not exported together.</p>
        <div className="flex flex-wrap gap-2">{EXPORT_7_SCOPES.map(scope => <Badge key={scope} variant="outline">{scope}</Badge>)}</div>
        <p className="text-sm text-muted-foreground">Use the relevant register's authorised export workflow. This preview does not certify consent, access controls, data retention, immutability or audit readiness.</p>
      </div>}

      <div className="flex flex-wrap items-center gap-2 border-t pt-3"><span className="text-xs font-semibold">Record in the relevant workspace:</span>{links.map(link => <Link key={link.key} className="rounded-md border px-2 py-1 text-xs font-medium text-brand hover:bg-accent" to={link.to}>{link.label}</Link>)}</div>
    </section>
  );
}

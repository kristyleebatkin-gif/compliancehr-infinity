import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, AlertTriangle, FileText, Download, Layers, ClipboardCheck, Sparkles, Clock,
  ArrowRight, RefreshCw, Award, Wrench, CheckSquare, Building2,
  Users, HeartHandshake, CalendarClock, MessagesSquare, Flame, FolderLock, DollarSign,
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/lib/csvExport';
import {
  getHeaderView,
} from '@/lib/fullColourTiles';
import { useRole } from '@/lib/useRole';
import { validRosterRange, timeToMinutes } from '@/lib/rostering';
import { routeDiaryEntry } from '@/lib/commRouting';
import { useToast } from '@/components/ui/use-toast';
import {
  MASTER_98_DOCUMENTS,
  MASTER_DEVELOPMENT_REGISTER,
  buildAll356Checkpoints,
} from '@/lib/masterControlAndAuditData';
import MasterSkillsAndInstructionsStudio from '@/components/training/MasterSkillsAndInstructionsStudio';
import SmartMailroomHub from '@/components/documents/SmartMailroomHub';
import AdvancedIntelligenceAndToolsSuite from '@/components/operations/AdvancedIntelligenceAndToolsSuite';
import BestInClassBenchmarkSuite from '@/components/operations/BestInClassBenchmarkSuite';
import { MasterAudit356Tab, DocumentControl98Tab } from '@/components/operations/ControlCentreCheckpointsAndDocsTabs';
import { EndOfShiftWorkflowTab, DevelopmentRegister31Tab } from '@/components/operations/ControlCentreEndOfShiftAndDevTabs';

const HEADER_GRADIENT =
  'linear-gradient(120deg, #0072FF 0%, #0A2B6D 13%, #5A00D6 26%, #A100FF 39%, #FF2E9A 50%, #A100FF 61%, #5A00D6 74%, #0A2B6D 87%, #0072FF 100%)';

const COUNT_MODULES = { StaffProfile: 'our-staff', ParticipantProfile: 'our-participants', Shift: 'rostering', ShiftNote: 'communications', Incident: 'incidents', Risk: 'risks', TodoTask: 'tasks', Policy: 'compliance', EmployeeDocument: 'documents', LeaveRequest: 'human-resources', QualityItem: 'quality', Invoice: 'invoicing' };
export default function InfinityControlCentreMasterSuite(props = {}) {
  const { user, can } = useRole();
  const tenantId = user?.tenant_id || user?.data?.tenant_id || '';
  const allowed = Object.keys(COUNT_MODULES).filter(entity => can(COUNT_MODULES[entity])).join(',');
  const canRecord = can('communications') && can('our-staff') && can('our-participants');
  return <ScopedMasterSuite key={JSON.stringify([user?.id, tenantId, user?.role, allowed, canRecord])} {...props} tenantId={tenantId} allowed={allowed} canRecord={canRecord} />;
}
function ScopedMasterSuite({ initialTab = 'control-centre', tenantId, allowed, canRecord }) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [queueUnavailable, setQueueUnavailable] = useState(true);

  // Live database counts & approval queue records
  const [counts, setCounts] = useState({
    staff: null,
    participants: null,
    shifts: null,
    shiftNotes: null,
    incidents: null,
    risks: null,
    tasks: null,
    policies: null,
    documents: null,
    leaveRequests: null,
    qualityItems: null,
    invoices: null,
  });
  const [pendingApprovals, setPendingApprovals] = useState([]);

  // Tab 2: 356 Checkpoints state
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [chkSearch, setChkSearch] = useState('');
  const [chkFilter, setChkFilter] = useState('ALL');
  const [createdTasks, setCreatedTasks] = useState({});

  // Tab 3: 98 Documents state
  const [docSearch, setDocSearch] = useState('');
  const [docCatFilter, setDocCatFilter] = useState('ALL');
  const [previewDoc, setPreviewDoc] = useState(null);

  // Tab 4: End-of-Shift Checklist & Shift Note quick workflow (Sections 9 & 10)
  const [eosForm, setEosForm] = useState({
    workerName: '',
    participantName: '',
    shiftDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' }),
    clockOutTime: '',
    activitiesCompleted: '',
    goalProgress: '',
    wellbeingObservations: '',
    medicationSupervised: '',
    vehicleSafetyChecked: '',
    travelKm: '0',
    incidentOrHazard: '',
    handoverNotes: '',
    declarationAccepted: false,
  });
  const [savingEos, setSavingEos] = useState(false);

  // Tab 5: Development Register & Management Acceptance state (Sections 29, 30, 31)
  const [devSearch, setDevSearch] = useState('');
  const loadLiveTelemetry = useCallback(async () => {
    if (!tenantId) return;
    const canRead = entity => allowed.split(',').includes(entity);
    const count = async entity => {
      if (!canRead(entity)) return null;
      try { const value = await base44.entities[entity].count({ tenant_id: tenantId }); return Number.isSafeInteger(value) && value >= 0 ? value : null; }
      catch { return null; }
    };
    setLoading(true);
    try {
      const [
        staff,
        participants,
        shifts,
        shiftNotes,
        incidents,
        risks,
        tasks,
        policies,
        documents,
        leaveRequests,
        qualityItems,
        invoices,
        pendingTasksPage,
        openIncidentsPage,
      ] = await Promise.all([
        count('StaffProfile'),
        count('ParticipantProfile'),
        count('Shift'),
        count('ShiftNote'),
        count('Incident'),
        count('Risk'),
        count('TodoTask'),
        count('Policy'),
        count('EmployeeDocument'),
        count('LeaveRequest'),
        count('QualityItem'),
        count('Invoice'),
        canRead('TodoTask') ? base44.entities.TodoTask.filter(
          { tenant_id: tenantId, status: { $in: ['Pending', 'Pending Approval', 'In Progress', 'Overdue'] } },
          { sort: '-created_date', limit: 6 }
        ).catch(() => null) : null,
        canRead('Incident') ? base44.entities.Incident.filter(
          { tenant_id: tenantId, status: { $in: ['Reported', 'Under Investigation', 'Action Required'] } },
          { sort: '-created_date', limit: 4 }
        ).catch(() => null) : null,
      ]);

      setCounts({
        staff,
        participants,
        shifts,
        shiftNotes,
        incidents,
        risks,
        tasks,
        policies,
        documents,
        leaveRequests,
        qualityItems,
        invoices,
      });

      const queueReadable = Array.isArray(pendingTasksPage?.items) && Array.isArray(openIncidentsPage?.items);
      setQueueUnavailable(!queueReadable);
      const queue = [
        ...(pendingTasksPage?.items || []).map((t) => ({
          id: t.id,
          kind: 'Task / Sign-Off',
          title: t.title,
          status: t.status || 'Pending',
          priority: t.priority || 'Medium',
          entity: 'TodoTask',
          route: '/tasks',
        })),
        ...(openIncidentsPage?.items || []).map((inc) => ({
          id: inc.id,
          kind: 'Incident Review',
          title: inc.title,
          status: inc.status || 'Reported',
          priority: inc.severity || 'High',
          entity: 'Incident',
          route: `/incidents/${inc.id}`,
        })),
      ];
      setPendingApprovals(queueReadable ? queue : []);
    } finally {
      setLoading(false);
    }
  }, [tenantId, allowed]);

  useEffect(() => {
    loadLiveTelemetry();
  }, [loadLiveTelemetry]);

  const all356Checkpoints = useMemo(() => buildAll356Checkpoints(counts).map(chk => createdTasks[chk.id] ? { ...chk, correctiveAction: 'Task creation confirmed in this session; evidence still requires review.' } : chk), [counts, createdTasks]);

  const filteredCheckpoints = useMemo(() => {
    const q = chkSearch.trim().toLowerCase();
    return all356Checkpoints.filter((c) => {
      if (selectedCat !== 'ALL' && c.categoryId !== selectedCat) return false;
      if (chkFilter === 'RECORDS' && !(c.evidenceCount > 0)) return false;
      if (chkFilter === 'GAP' && c.evidenceCount > 0) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.categoryTitle.toLowerCase().includes(q) ||
        c.requiredDocCode.toLowerCase().includes(q) ||
        c.legislation.toLowerCase().includes(q)
      );
    });
  }, [all356Checkpoints, selectedCat, chkFilter, chkSearch]);

  // Filtered 98 Master Documents
  const filtered98Docs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return MASTER_98_DOCUMENTS.filter((d) => {
      if (docCatFilter !== 'ALL' && d.categoryId !== docCatFilter) return false;
      if (!q) return true;
      return (
        d.code.toLowerCase().includes(q) ||
        d.docNumber.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.docType.toLowerCase().includes(q)
      );
    });
  }, [docSearch, docCatFilter]);

  // Filtered 31 Development Register rows
  const devRegisterRows = useMemo(() => {
    const q = devSearch.trim().toLowerCase();
    return MASTER_DEVELOPMENT_REGISTER.filter((r) => {
      if (!q) return true;
      return (
        r.requirement_id.toLowerCase().includes(q) ||
        r.module.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.required_function.toLowerCase().includes(q)
      );
    });
  }, [devSearch]);

  // Catalogue corrective tasks are records, not evidence or sign-off.
  const handleCreateCheckpointTask = async (chk) => {
    try {
      if (!tenantId || !allowed.split(',').includes('TodoTask')) throw new Error('Approved task access in a business is required.');
      const title = `[${chk.id}] Audit Corrective Action: ${chk.subject}`;
      const existing = await base44.entities.TodoTask.filter({ tenant_id: tenantId, title, status: { $in: ['Pending', 'Open', 'In Progress', 'Pending Approval'] } }, { limit: 2 });
      if (!Array.isArray(existing?.items)) throw new Error('Could not check existing tasks.');
      if (existing.items.length) { toast({ title: 'An open corrective task already exists', description: 'Review the Tasks register.' }); return; }
      const task = await base44.entities.TodoTask.create({
        tenant_id: tenantId, title, task_type: 'Compliance Audit Remediation', module: chk.categoryTitle, priority: 'High', status: 'Pending',
        how_to_complete: `Review ${chk.id} and link actual relevant evidence; proposed document reference ${chk.requiredDocCode}.`,
      });
      if (!task?.id) throw new Error('Corrective task write not confirmed.');
      setCreatedTasks(previous => ({ ...previous, [chk.id]: task.id }));
      toast({ title: 'Corrective task recorded', description: 'Evidence acceptance remains open.' });
      await loadLiveTelemetry();
    } catch (error) { toast({ title: 'Task creation not confirmed', description: error.message + ' Review Tasks before retrying.', variant: 'destructive' }); }
  };

  // Word (.doc) generator following Section 25 Document Design standard
  const handleDownloadWordDoc = (doc) => {
    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${doc.code} - ${doc.title}</title>
<style>
  body { font-family: Arial, sans-serif; color: #12214B; background: #ffffff; margin: 28px; }
  .top-bar { border-top: 10px solid #12214B; background: #F4EAFB; padding: 16px; border-bottom: 3px solid #7138B6; }
  h1 { color: #12214B; font-size: 20px; margin: 4px 0; }
  h2 { color: #442078; font-size: 14px; border-bottom: 2px solid #A45CDE; padding-bottom: 4px; margin-top: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
  th { background: #442078; color: #ffffff; text-align: left; padding: 7px; border: 1px solid #7138B6; }
  td { padding: 7px; border: 1px solid #A45CDE; background: #ffffff; }
  .lavender { background: #F4EAFB; font-weight: bold; width: 28%; }
  .sig-box { margin-top: 22px; padding: 12px; border: 2px solid #184A9C; background: #F4EAFB; }
</style>
</head>
<body>
  <div class="top-bar">
    <div style="font-size:11px;font-weight:bold;color:#7138B6;">COMPLIANCEHR INFINITY · DRAFT DOCUMENT TEMPLATE — NOT APPROVED</div>
    <h1>${doc.code}: ${doc.title}</h1>
    <div style="font-size:11px;color:#184A9C;">Document No: ${doc.docNumber} · Version: ${doc.version} · Issue Date: ${doc.issueDate} · Review Date: ${doc.reviewDate}</div>
  </div>
  <h2>1. Document Control &amp; Governance Metadata</h2>
  <table>
    <tr><td class="lavender">Document Number</td><td>${doc.docNumber} (${doc.code})</td><td class="lavender">Category</td><td>${doc.categoryId} (${doc.docType})</td></tr>
    <tr><td class="lavender">Version</td><td>${doc.version}</td><td class="lavender">Status</td><td>${doc.status}</td></tr>
    <tr><td class="lavender">Issue Date</td><td>${doc.issueDate}</td><td class="lavender">Scheduled Review</td><td>${doc.reviewDate}</td></tr>
    <tr><td class="lavender">Target Audience</td><td>${doc.audience}</td><td class="lavender">Proposed Checkpoint References</td><td>${doc.linkedCheckpoints.join(', ')}</td></tr>
  </table>
  <h2>2. Purpose &amp; Scope</h2>
  <p>${doc.purpose}</p>
  <h2>3. Procedures &amp; Operational Responsibilities</h2>
  <p>${doc.responsibilities}</p>
  <h2>4. Required Information &amp; Verification Fields</h2>
  <p>${doc.requiredFields}</p>
  <table>
    <tr><th>Field / Requirement</th><th>Operational Entry / Verification</th><th>Verified By &amp; Date</th></tr>
    <tr><td>Subject / Person / Site</td><td>&nbsp;</td><td>&nbsp;</td></tr>
    <tr><td>Operational Evidence Reference</td><td>&nbsp;</td><td>&nbsp;</td></tr>
    <tr><td>Risk / Safeguard Controls Checked</td><td>&nbsp;</td><td>&nbsp;</td></tr>
    <tr><td>Follow-Up / Review Action</td><td>&nbsp;</td><td>&nbsp;</td></tr>
  </table>
  <div class="sig-box">
    <strong>Approval &amp; Digital Signature</strong><br/>
    Approver: Not recorded<br/>
    Signature: ___________________________ &nbsp;&nbsp; Date: ___________________ &nbsp;&nbsp; Page 1 of 1
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.code}-${doc.title.replace(/[^a-z0-9]+/gi, '-')}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: `Word Document Generated (${doc.code})`,
      description: 'Draft template downloaded for review; not an approved policy.',
    });
  };

  const handleFileDocToPolicyRegister = async (doc) => {
    try {
      if (!tenantId || !allowed.split(',').includes('Policy')) throw new Error('Approved policy access in a business is required.');
      const documentName = `${doc.code} — ${doc.title}`;
      const existing = await base44.entities.Policy.filter({ tenant_id: tenantId, document_name: documentName }, { limit: 2 });
      if (!Array.isArray(existing?.items)) throw new Error('Existing policy lookup was not confirmed.');
      if (existing.items.length) { toast({ title: 'A matching policy already exists', description: 'Review the existing policy and its version history.' }); return; }
      const policy = await base44.entities.Policy.create({
        tenant_id: tenantId, document_name: documentName, category: 'Governance', version: 'Draft template', status: 'Draft',
        description: 'Proposed catalogue template; requires content, applicability and approval review.',
        content: `${doc.purpose}\n\nResponsibilities: ${doc.responsibilities}\nRequired Fields: ${doc.requiredFields}`,
      });
      if (!policy?.id || policy.status !== 'Draft') throw new Error('Draft policy write not confirmed.');
      toast({ title: 'Draft saved to Policy Register', description: 'Review and approve using the existing policy workflow.' });
      await loadLiveTelemetry();
    } catch (error) { toast({ title: 'Draft save not confirmed', description: error.message, variant: 'destructive' }); }
  };

  // Save End-of-Shift Checklist & Mandatory Progress Note (Sections 9 & 10)
  const handleSaveEndOfShiftChecklist = async e => {
    e.preventDefault();
    if (!eosForm.participantName.trim() || !eosForm.workerName.trim() || !eosForm.activitiesCompleted.trim() || !validRosterRange(eosForm.shiftDate, eosForm.shiftDate) || timeToMinutes(eosForm.clockOutTime) === null || !eosForm.vehicleSafetyChecked || !eosForm.medicationSupervised || !eosForm.incidentOrHazard || !eosForm.declarationAccepted || !Number.isFinite(Number(eosForm.travelKm)) || Number(eosForm.travelKm) < 0) {
      toast({ title: 'Complete the required shift details and declaration', variant: 'destructive' }); return;
    }
    setSavingEos(true);
    let record;
    try {
      if (!tenantId || !canRecord) throw new Error('Approved business, communication and profile access is required.');
      const actor = await base44.auth.me();
      if (!actor?.id || !actor.email || (actor.tenant_id || actor.data?.tenant_id) !== tenantId) throw new Error('Sign in before recording observations.');
      const [person, worker] = await Promise.all([
        base44.entities.ParticipantProfile.filter({ tenant_id: tenantId, full_name: eosForm.participantName.trim() }, { limit: 2 }),
        base44.entities.StaffProfile.filter({ tenant_id: tenantId, full_name: eosForm.workerName.trim() }, { limit: 2 }),
      ]);
      if (person?.items?.length !== 1 || worker?.items?.length !== 1) throw new Error('Participant and worker must each match exactly one profile.');
      const note = await base44.entities.CommunicationEntry.create({
        tenant_id: tenantId, entry_kind: 'Shift Note', person_type: 'Participant', person_name: person.items[0].full_name, staff_involved: [worker.items[0].full_name],
        note_type: 'Shift Note', module: 'Communications', subject: 'End-of-shift observations — ' + person.items[0].full_name,
        body: 'Reported clock-out: ' + eosForm.clockOutTime + '\nActivities: ' + eosForm.activitiesCompleted + '\nGoal observations (not linked): ' + eosForm.goalProgress + '\nWellbeing: ' + eosForm.wellbeingObservations + '\nReported vehicle check: ' + eosForm.vehicleSafetyChecked + '\nIncident/hazard: ' + eosForm.incidentOrHazard + '\nHandover: ' + eosForm.handoverNotes + '\nDeclaration made by submitting account: ' + (actor.full_name || actor.email) + '. No independent verification or shift sign-off.',
        medication_supervised: eosForm.medicationSupervised, travel_km: Number(eosForm.travelKm), entry_date: eosForm.shiftDate, entry_time: eosForm.clockOutTime,
        sender_name: actor.full_name || actor.email, sender_email: actor.email,
      });
      if (!note?.id) throw new Error('Note write not confirmed. Review Communications before retrying.');
      record = note;
      const routing = await routeDiaryEntry(record);
      const warnings = [...routing.failures];
      if (eosForm.handoverNotes.trim()) {
        try {
          if (!allowed.split(',').includes('TodoTask')) throw new Error('Task access required');
          const task = await base44.entities.TodoTask.create({ tenant_id: tenantId, title: 'Review shift handover — ' + person.items[0].full_name, task_type: 'Shift Handover', module: 'Rostering & Shift Notes', due_date: eosForm.shiftDate, priority: 'Medium', status: 'Pending', linked_entity_type: 'CommunicationEntry', linked_entity_id: record.id, notes: 'Review the linked note and assign the handover recipient.' });
          if (!task?.id) throw new Error('Handover task write not confirmed');
        } catch { warnings.push('Handover task not confirmed. Review Tasks before retrying.'); }
      }
      toast({ title: 'Observations saved', description: warnings.length ? warnings.join(' · ') : 'Note saved in Communications. Clock-out, goal linkage and reminder cancellation require their own verified workflow.' });
    } catch (error) {
      toast({ title: record?.id ? 'Note saved — related action not confirmed' : 'Save not confirmed', description: error.message, variant: 'destructive' });
    } finally {
      if (record?.id) {
        setEosForm(prev => ({ ...prev, clockOutTime: '', activitiesCompleted: '', goalProgress: '', wellbeingObservations: '', handoverNotes: '', vehicleSafetyChecked: '', medicationSupervised: '', incidentOrHazard: '', declarationAccepted: false, travelKm: '0' }));
        await loadLiveTelemetry();
      }
      setSavingEos(false);
    }
  };

  const evidencedCount = all356Checkpoints.filter(c => c.hasOperationalEvidence).length;

  return (
    <section
      className="overflow-hidden rounded-2xl p-[3px] shadow-md"
      style={{
        background:
          'linear-gradient(120deg, #00C6FF 0%, #0072FF 22%, #5A00D6 48%, #A100FF 74%, #FF2E9A 100%)',
      }}
    >
      <div
        className="rounded-[13px] p-3 space-y-3"
        style={{
          background: 'linear-gradient(165deg, #061A44 0%, #0A2B6D 55%, #141B4D 100%)',
        }}
      >
      {/* ==================== MASTER HEADER BANNER — ENLARGED HEADER, BLACK SUBTITLE, MATCHED-LENGTH REFRESH/EXPORT & 1-LINE 17 CATEGORIES ==================== */}
      <div
        className="w-full rounded-2xl p-[4px] shadow-sm"
        style={{
          background:
            'linear-gradient(120deg, #00C6FF 0%, #0072FF 22%, #5A00D6 48%, #A100FF 74%, #FF2E9A 100%)',
        }}
      >
        <div className="flex flex-col items-center justify-center rounded-[12px] bg-white px-4 py-3.5 sm:px-6 sm:py-4 text-center space-y-2.5">
          {/* Header: Line 1 = Infinity Control Centre · Line 2 (under Control, beside Audit) = & Master Audit */}
          <h2 className="font-editorial text-2xl sm:text-3xl md:text-4xl font-extrabold leading-tight tracking-tight text-center">
            <span className="block">
              <span className="text-[#0A2B6D]">Infinity </span>
              <span className="font-editorial-italic bg-gradient-to-r from-[#0072FF] via-[#5A00D6] to-[#FF2E9A] bg-clip-text text-transparent">
                Control Centre
              </span>
            </span>
            <span className="block bg-gradient-to-r from-[#5A00D6] via-[#A100FF] to-[#FF2E9A] bg-clip-text text-transparent">
              &amp; Master Audit
            </span>
          </h2>

          {/* Subtitle: Dark Writing on Pure White Background */}
          <p className="mx-auto max-w-4xl text-center text-xs sm:text-sm font-extrabold leading-snug text-[#0A2B6D] bg-white">
            <span className="block text-[#0A2B6D]">
              Unified Executive Oversight · Evidence review and source registers
            </span>
            <span className="block text-[#0A2B6D]">
              End-of-Shift Workflow · Full Word, PDF &amp; Excel Register Exports
            </span>
          </p>

          {/* Minimised Refresh, Export & 17 Categories Tiles Spanning the Same Compact Width */}
          <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-1">
            <div className="grid w-full grid-cols-2 gap-1">
              <div
                className="rounded-full p-[1.5px] shadow-2xs"
                style={{
                  background:
                    'linear-gradient(120deg, #00C6FF 0%, #0072FF 22%, #5A00D6 48%, #A100FF 74%, #FF2E9A 100%)',
                }}
              >
                <button
                  type="button"
                  onClick={loadLiveTelemetry}
                  disabled={loading}
                  className="gradient-brand flex h-[20px] w-full items-center justify-center gap-1 rounded-full px-2 text-[8.5px] sm:text-[9px] font-extrabold text-white transition-all hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                  style={{ background: getHeaderView(2), color: '#FFFFFF' }}
                >
                  <RefreshCw className={`h-2.5 w-2.5 shrink-0 text-white ${loading ? 'animate-spin' : ''}`} style={{ color: '#FFFFFF' }} />
                  <span style={{ color: '#FFFFFF' }}>Refresh Live Telemetry</span>
                </button>
              </div>

              <div
                className="rounded-full p-[1.5px] shadow-2xs"
                style={{
                  background:
                    'linear-gradient(120deg, #00C6FF 0%, #0072FF 22%, #5A00D6 48%, #A100FF 74%, #FF2E9A 100%)',
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'compliancehr-infinity-356-checkpoints-audit.csv',
                      [
                        { key: 'id', label: 'Checkpoint ID' },
                        { key: 'categoryId', label: 'Category ID' },
                        { key: 'categoryTitle', label: 'Category' },
                        { key: 'subject', label: 'Subject / Control' },
                        { key: 'legislation', label: 'Legislation & Standard' },
                        { key: 'requiredDocCode', label: 'Required Document' },
                        { key: 'evidenceEntity', label: 'Operational Register' },
                        { key: 'evidenceCount', label: 'Live Record Count' },
                        { key: 'assessmentResult', label: 'Assessment Status' },
                        { key: 'gapIdentified', label: 'Gap / Verification Note' },
                        { key: 'correctiveAction', label: 'Corrective Action' },
                        { key: 'dueDate', label: 'Due Date' },
                        { key: 'owner', label: 'Owner' },
                      ],
                      all356Checkpoints
                    )
                  }
                  className="gradient-brand flex h-[20px] w-full items-center justify-center gap-1 rounded-full px-2 text-[8.5px] sm:text-[9px] font-extrabold text-white transition-all hover:opacity-95 whitespace-nowrap"
                  style={{ background: getHeaderView(4), color: '#FFFFFF' }}
                >
                  <Download className="h-2.5 w-2.5 shrink-0 text-white" style={{ color: '#FFFFFF' }} />
                  <span style={{ color: '#FFFFFF' }}>Export 356 Checkpoints (Excel/CSV)</span>
                </button>
              </div>
            </div>

            {/* Minimised 1-Line 17 Categories Tile Matching the Exact Combined Width Above */}
            <div
              className="w-full rounded-full p-[1.5px] shadow-2xs"
              style={{
                background:
                  'linear-gradient(120deg, #00C6FF 0%, #0072FF 22%, #5A00D6 48%, #A100FF 74%, #FF2E9A 100%)',
              }}
            >
              <div
                className="gradient-brand flex h-[20px] w-full items-center justify-center gap-1.5 rounded-full px-2.5 text-[8.5px] sm:text-[9px] font-extrabold tracking-wide text-white whitespace-nowrap"
                style={{ background: getHeaderView(6), color: '#FFFFFF' }}
              >
                <ShieldCheck className="h-2.5 w-2.5 shrink-0 text-white" style={{ color: '#FFFFFF' }} />
                <span style={{ color: '#FFFFFF' }}>
                  17 Categories · 356 Checkpoints · 98 Draft Templates · 31 Dev Register Items
                </span>
              </div>
            </div>
          </div>

          {/* 9 Numbered Command Navigation Tiles — Visually Matching Quick Access */}
          <div className="grid auto-rows-fr w-full grid-cols-2 gap-2 pt-1 sm:grid-cols-3 md:grid-cols-6 lg:grid-cols-9 items-stretch text-left">
            {[
              { id: 'control-centre', label: '1. Control Centre', category: 'Oversight', sub: 'Live Telemetry', icon: Building2 },
              { id: 'master-audit-356', label: '2. 356 Audit Checks', category: 'Audit', sub: 'Evidence review required', icon: ClipboardCheck },
              { id: 'document-control-98', label: '3. 98 Master Docs', category: 'Documents', sub: 'Draft templates', icon: FileText },
              { id: 'end-of-shift', label: '4. End-of-Shift', category: 'Shifts', sub: 'Clock-Out & Notes', icon: Clock },
              { id: 'skills-17-point', label: '5. Skills & 17-Pt', category: 'Training', sub: 'Competency Studio', icon: Award },
              { id: 'smart-mailroom', label: '6. Smart Mailroom', category: 'Mailroom', sub: 'Auto-Route Hub', icon: Layers },
              { id: 'advanced-ai-tools', label: '7. AI & 12 Tools', category: 'AI Suite', sub: 'Human Gate', icon: Sparkles },
              { id: 'best-in-class', label: '8. Best-In-Class', category: 'Benchmarks', sub: 'PRODA · SCHADS', icon: Wrench },
              { id: 'dev-register-31', label: '9. Dev Register', category: 'Verification', sub: '15-Pt Check', icon: CheckSquare },
            ].map((tab, idx) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              const headerBg = getHeaderView(idx);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={active}
                  className={`group flex h-full min-h-[92px] flex-col gap-[3px] rounded-xl border-2 bg-[#0A2B6D] p-[3px] text-left transition-all duration-200 focus-visible:outline-none ${
                    active
                      ? 'border-[#5A00D6] shadow-md ring-2 ring-[#5A00D6]/25 ring-offset-1'
                      : 'border-[#0A2B6D] hover:-translate-y-0.5 hover:border-[#0072FF] hover:shadow-md'
                  }`}
                >
                  <div className="flex w-full flex-1 flex-col overflow-hidden rounded-[8px] bg-white">
                    <div
                      className="flex min-h-[36px] w-full items-center justify-between gap-1 px-1.5 py-1 text-white"
                      style={{ background: headerBg }}
                    >
                      <div className="flex min-w-0 items-center gap-1">
                        <Icon className="h-3 w-3 shrink-0 text-white" style={{ color: '#FFFFFF' }} />
                        <span
                          className="min-w-0 text-[9.5px] font-extrabold leading-[11px] tracking-tight text-white"
                          style={{ color: '#FFFFFF', wordBreak: 'normal', overflowWrap: 'normal' }}
                        >
                          {tab.label}
                        </span>
                      </div>
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          active ? 'bg-[#00C6FF]' : 'bg-white/75'
                        }`}
                      />
                    </div>

                    <div className="flex min-h-[38px] w-full flex-1 items-center justify-between gap-1 border-t border-[#0A2B6D]/10 bg-white px-1.5 py-1">
                      <span className="line-clamp-2 min-w-0 flex-1 break-words text-[10px] font-bold leading-[12.5px] text-[#0A2B6D]/85">
                        {tab.sub}
                      </span>
                      <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#0072FF] transition group-hover:translate-x-0.5 group-hover:text-[#FF2E9A]" />
                    </div>
                  </div>

                  <div className="flex h-[5px] w-full items-center justify-center">
                    <span
                      className={`h-[2.5px] w-6 rounded-full transition-all ${
                        active ? 'w-8 bg-[#00C6FF]' : 'bg-white/45 group-hover:bg-white/80'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ==================== TAB 1: INFINITY CONTROL CENTRE — QUICK ACCESS SCREEN CARDS ==================== */}
      {activeTab === 'control-centre' && (
        <div className="p-1.5 space-y-2 rounded-xl bg-white">
          {/* 12 Live Operational Register Telemetry Tiles */}
          <div className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6 items-stretch bg-white">
            {[
              { category: 'People & HR', icon: Users, label: 'Staff profiles', value: counts.staff, route: '/our-employees', sub: 'Screening & Profiles' },
              { category: 'Care & Support', icon: HeartHandshake, label: 'Participants', value: counts.participants, route: '/our-participants', sub: 'Plans, Goals & Consents' },
              { category: 'Rostering', icon: CalendarClock, label: 'Rostered Shifts', value: counts.shifts, route: '/roster', sub: 'Daily/Weekly Schedule' },
              { category: 'Communications', icon: MessagesSquare, label: 'Legacy shift-note records', value: counts.shiftNotes, route: '/communications', sub: 'Mandatory Progress' },
              { category: 'Safety & WHS', icon: AlertTriangle, label: 'Incident Clinic', value: counts.incidents, route: '/incidents', sub: 'Incident records' },
              { category: 'Risk Control', icon: Flame, label: 'Risk & Hazards', value: counts.risks, route: '/risks', sub: 'Risk register' },
              { category: 'Work & Tasks', icon: ClipboardCheck, label: 'Management Tasks', value: counts.tasks, route: '/tasks', sub: 'Overdue & Approvals' },
              { category: 'Governance', icon: ShieldCheck, label: 'Policy records', value: counts.policies, route: '/compliance', sub: 'Version Controlled' },
              { category: 'Document Vault', icon: FolderLock, label: 'Employee documents', value: counts.documents, route: '/documents', sub: 'Expiry Monitored' },
              { category: 'HR & Leave', icon: Clock, label: 'Leave Requests', value: counts.leaveRequests, route: '/hr', sub: 'Leave records' },
              { category: 'Quality & CAPA', icon: Award, label: 'Quality CAPA Items', value: counts.qualityItems, route: '/quality', sub: 'Continuous Improvement' },
              { category: 'Finance & NDIS', icon: DollarSign, label: 'Invoices & Claims', value: counts.invoices, route: '/invoicing', sub: 'Invoice records' },
            ].map((m, idx) => {
              const TileIcon = m.icon;
              const headerBg = getHeaderView(idx);
              return (
                <Link
                  key={m.label}
                  to={m.route}
                  title={`${m.label} — ${m.sub}`}
                  className="group flex h-full min-h-[92px] flex-col gap-[3px] rounded-xl border-2 border-[#0A2B6D] bg-[#0A2B6D] p-[3px] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0072FF] hover:shadow-md"
                >
                  <div className="flex flex-1 flex-col overflow-hidden rounded-[8px] bg-white">
                    <div
                      className="flex min-h-[36px] items-center justify-between gap-1 px-1.5 py-1 text-white"
                      style={{ background: headerBg }}
                    >
                      <div className="flex min-w-0 items-center gap-1">
                        <TileIcon className="h-3 w-3 shrink-0 text-white" style={{ color: '#FFFFFF' }} />
                        <span className="min-w-0 text-[9.5px] font-extrabold leading-[11px] tracking-tight text-white">
                          {m.label}
                        </span>
                      </div>
                      <span className="rounded-full bg-white px-1.5 py-0.2 text-[9.5px] font-black text-[#0A2B6D]">
                        {loading ? '…' : m.value ?? '—'}
                      </span>
                    </div>
                    <div className="flex min-h-[38px] flex-1 items-center justify-between gap-1 border-t border-[#0A2B6D]/10 bg-white px-1.5 py-1">
                      <span className="line-clamp-2 min-w-0 flex-1 break-words text-[10px] font-bold leading-[12.5px] text-[#0A2B6D]/85">
                        {m.sub}
                      </span>
                      <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#0072FF] transition group-hover:translate-x-0.5 group-hover:text-[#FF2E9A]" />
                    </div>
                  </div>
                  <div className="flex h-[5px] items-center justify-center">
                    <span className="h-[2.5px] w-6 rounded-full bg-white/45 transition-all group-hover:bg-white/80" />
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Non-Numbered Command Centre Tiles With Pure White Inside Text Boxes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 items-stretch bg-white">
            {/* Compact Central Management Approval Queue */}
            <div className="flex w-full rounded-xl border border-[#0A2B6D]/30 bg-white p-1.5 shadow-2xs">
              <div className="flex w-full flex-col justify-between rounded-[7px] bg-white text-center space-y-1">
                <div
                  className="gradient-brand flex min-h-[22px] w-full items-center justify-center gap-1.5 rounded-lg px-2 py-0.5 text-center text-white"
                  style={{
                    background: getHeaderView(0),
                    color: '#FFFFFF',
                  }}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full border border-white bg-white"
                    style={{ boxShadow: '0 0 8px 3px #FFFFFF, 0 0 12px 2px #00C6FF' }}
                  />
                  <h3 className="text-[9px] font-extrabold uppercase tracking-wider text-white" style={{ color: '#FFFFFF' }}>
                    Management review preview ({queueUnavailable || loading ? '—' : pendingApprovals.length + ' shown'})
                  </h3>
                </div>

                {loading || queueUnavailable || pendingApprovals.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-[#0A2B6D]/20 bg-white px-2 py-1 text-center text-[10px] font-extrabold text-[#0A2B6D]">
                    {loading ? 'Loading review records…' : queueUnavailable ? 'Review queue unavailable. Refresh or open Approval Inbox.' : 'No matching records returned in this preview.'}
                  </div>
                ) : (
                  <div className="space-y-1 max-h-24 overflow-y-auto bg-white">
                    {pendingApprovals.map((item) => (
                      <div
                        key={`${item.entity}-${item.id}`}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-[#0A2B6D]/25 bg-white px-2 py-1 text-center"
                      >
                        <div className="min-w-0 flex-1 text-center text-[9.5px] font-extrabold text-[#0A2B6D] truncate">
                          {item.kind} · {item.title}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Link
                            to={item.route}
                            className="inline-flex h-5 items-center rounded-full border border-[#0A2B6D] bg-white px-2 text-[8.5px] font-extrabold text-[#0A2B6D]"
                          >
                            Review
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Compact Master Audit Report Summary Tile */}
            <div className="flex w-full rounded-xl border border-[#0A2B6D]/30 bg-white p-1.5 shadow-2xs">
              <div className="flex w-full flex-col items-center justify-between gap-1.5 rounded-[7px] bg-white text-center">
                <div
                  className="gradient-brand flex min-h-[22px] w-full items-center justify-center gap-1.5 rounded-lg px-2 py-0.5 text-center text-white"
                  style={{
                    background: getHeaderView(4),
                    color: '#FFFFFF',
                  }}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full border border-white bg-white"
                    style={{ boxShadow: '0 0 8px 3px #FFFFFF, 0 0 12px 2px #00C6FF' }}
                  />
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-white" style={{ color: '#FFFFFF' }}>
                    Master Audit Catalogue · 356 checkpoints require review
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('master-audit-356')}
                  className="gradient-brand rounded-full px-3 py-0.5 text-[9.5px] font-extrabold text-white"
                  style={{ background: getHeaderView(5), color: '#FFFFFF' }}
                >
                  <span style={{ color: '#FFFFFF' }}>Open 356-Checkpoint Report →</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MASTER COMPLIANCE AUDIT (17 CATEGORIES · 356 CHECKPOINTS) ==================== */}
      {activeTab === 'master-audit-356' && (
        <MasterAudit356Tab
          evidencedCount={evidencedCount}
          selectedCat={selectedCat}
          setSelectedCat={setSelectedCat}
          chkSearch={chkSearch}
          setChkSearch={setChkSearch}
          chkFilter={chkFilter}
          setChkFilter={setChkFilter}
          filteredCheckpoints={filteredCheckpoints}
          handleCreateCheckpointTask={handleCreateCheckpointTask}
        />
      )}

      {/* ==================== TAB 3: MASTER DOCUMENT & DOCUMENT CONTROL (98 DOCUMENTS) ==================== */}
      {activeTab === 'document-control-98' && (
        <DocumentControl98Tab
          docSearch={docSearch}
          setDocSearch={setDocSearch}
          docCatFilter={docCatFilter}
          setDocCatFilter={setDocCatFilter}
          previewDoc={previewDoc}
          setPreviewDoc={setPreviewDoc}
          filtered98Docs={filtered98Docs}
          handleDownloadWordDoc={handleDownloadWordDoc}
          handleFileDocToPolicyRegister={handleFileDocToPolicyRegister}
        />
      )}

      {/* ==================== TAB 4: END-OF-SHIFT CHECKLIST & MANDATORY SHIFT NOTES (SECTIONS 9 & 10) ==================== */}
      {activeTab === 'end-of-shift' && (
        <EndOfShiftWorkflowTab
          eosForm={eosForm}
          setEosForm={setEosForm}
          savingEos={savingEos}
          handleSaveEndOfShiftChecklist={handleSaveEndOfShiftChecklist}
        />
      )}

      {/* ==================== TAB 5: MASTER SKILLS & 17-POINT SKILL INSTRUCTIONS (SECTIONS 13 & 14) ==================== */}
      {activeTab === 'skills-17-point' && (
        <div className="p-2 bg-white">
          <MasterSkillsAndInstructionsStudio onChanged={loadLiveTelemetry} />
        </div>
      )}

      {/* ==================== TAB 6: SMART MAILROOM & DOCUMENT INTELLIGENCE (SECTION 16) ==================== */}
      {activeTab === 'smart-mailroom' && (
        <div className="p-2 bg-white">
          <SmartMailroomHub onFiled={loadLiveTelemetry} />
        </div>
      )}

      {/* ==================== TAB 7: INFINITY AI ASSISTANT, SKILLS LIBRARY & 12 ADVANCED TOOLS (SECTIONS 26, 27, 28) ==================== */}
      {activeTab === 'advanced-ai-tools' && (
        <div className="p-2 bg-white">
          <AdvancedIntelligenceAndToolsSuite />
        </div>
      )}

      {/* ==================== TAB 8: BEST-IN-CLASS BENCHMARK & INTEGRATION SUITE ==================== */}
      {activeTab === 'best-in-class' && (
        <div className="p-2 bg-white">
          <BestInClassBenchmarkSuite onRefresh={loadLiveTelemetry} />
        </div>
      )}

      {/* ==================== TAB 9: DEVELOPMENT REGISTER & 15-POINT BASE44 VERIFICATION (SECTIONS 29, 30, 31) ==================== */}
      {activeTab === 'dev-register-31' && (
        <DevelopmentRegister31Tab
          devSearch={devSearch}
          setDevSearch={setDevSearch}
          devRegisterRows={devRegisterRows}
        />
      )}
      </div>
    </section>
  );
}
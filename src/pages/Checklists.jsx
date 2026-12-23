import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import {
  Plus,
  Trash2,
  ClipboardList,
  Check,
  Download,
  UploadCloud,
} from 'lucide-react';
import EmptyState from '@/components/EmptyState';
import { downloadCsv } from '@/lib/csvExport';
import ModuleShell from '@/components/module/ModuleShell';
import ModuleSearchBar from '@/components/module/ModuleSearchBar';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { statusTone } from '@/lib/statusStyles';
import { exportChecklistReference } from '@/lib/checklistReferenceExport';


export const ASSESSMENT_14_STANDARD_TYPES = [
  'Risk Assessments',
  'Emergency Planning',
  'Emergency Evacuation',
  'Medication Assessments',
  'Manual Handling Assessments',
  'Participant Risk Assessments',
  'Environmental Assessments',
  'Home Safety Assessments',
  'Clinical Assessments',
  'Skill Development Assessments',
  'Quality Assessments',
  'Audit Checklists',
  'Compliance Checklists',
  'Governance Checklists',
];

const BLANK_FORM = {
  title: '',
  category: 'Participant Risk Assessments',
  status: 'Draft',
  outcome: '',
  recommendations: '',
  actions: '',
  evidence_uri: '',
  evidence_name: '',
  reviewer: '',
  review_date: '',
  approved_by: '',
  approval_date: '',
  approval_status: 'Pending Approval',
  digital_signature: '',
  witness_signature: '',
  participant_id: '',
  participant_name: '',
  employee_id: '',
  employee_name: '',
  ndis_compliant: false,
  aged_care_compliant: false,
  due_date: '',
  notes: '',
};

export default function Checklists() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [lists, setLists] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState(BLANK_FORM);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError('');
      const tenant = user?.tenant_id || user?.data?.tenant_id;
      if (!tenant) throw new Error('Select a business first.');
      const [page, pPage, ePage] = await Promise.all([
        readDashboardCollection(options => base44.entities.Checklist.filter({ tenant_id: tenant }, options)),
        readDashboardCollection(options => base44.entities.ParticipantProfile.filter({ tenant_id: tenant }, { sort: 'full_name', ...options })),
        readDashboardCollection(options => base44.entities.StaffProfile.filter({ tenant_id: tenant }, { sort: 'full_name', ...options })),
      ]);
      if (page.error || pPage.error || ePage.error) throw new Error('Checklist or linked profile records could not be fully loaded.');
      setLists(page.items); setParticipants(pPage.items); setEmployees(ePage.items);
    } catch (e) { setError(e.message); setLists([]); setParticipants([]); setEmployees([]); }
    finally { setLoading(false); }
  }, [user?.id, user?.tenant_id, user?.data?.tenant_id]);

  useEffect(() => { load(); }, [load]);

  const handleUploadEvidence = async (file) => {
    if (!file || saving || uploading) return;
    if (file.size > 20 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type)) { setActionError('Attach a PDF or image under 20 MB.'); return; }
    setActionError('');
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      if (!file_uri) throw new Error('Private upload receipt not confirmed.');
      setForm((prev) => ({ ...prev, evidence_uri: file_uri, evidence_name: file.name }));
      toast({
        title: 'Assessment Evidence Attached',
        description: `${file.name} uploaded and stored privately.`,
      });
    } catch (e) { setActionError(e.message || 'Evidence could not be uploaded.'); } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!form.title.trim() || saving || uploading || error) return;
    setSaving(true); setActionError('');
    try {
      const tenant_id = user?.tenant_id || user?.data?.tenant_id;
      if (!tenant_id) throw new Error('Select a business first.');
      const participant = form.participant_id ? participants.find(p => p.id === form.participant_id) : null;
      const employee = form.employee_id ? employees.find(p => p.id === form.employee_id) : null;
      if ((form.participant_id && !participant) || (form.employee_id && !employee)) throw new Error('Re-select the linked profile.');
      const payload = {
        tenant_id, title: form.title.trim(), category: form.category,
        status: ['Draft', 'In Progress', 'Under Review', 'Action Required'].includes(form.status) ? form.status : 'Draft',
        outcome: form.outcome.trim(), recommendations: form.recommendations, actions: form.actions, notes: form.notes,
        ...(form.due_date ? { due_date: form.due_date } : {}),
        ...(participant ? { participant_id: participant.id, participant_name: participant.full_name } : {}),
        ...(employee ? { employee_id: employee.id, employee_name: employee.full_name } : {}),
        ...(form.evidence_uri ? { evidence_uri: form.evidence_uri, evidence_name: form.evidence_name } : {}),
        approval_status: 'Pending Approval', ndis_compliant: false, aged_care_compliant: false,
        items: [
          { text: 'Review relevant requirements and safeguards', done: false },
          { text: 'Document observed risks, controls, evidence and follow-up actions', done: false },
          { text: 'Submit assessment evidence for authorised review', done: false },
        ],
      };
      const created = await base44.entities.Checklist.create(payload);
      if (!created?.id || created.status !== payload.status || created.approval_status !== 'Pending Approval') throw new Error('Checklist receipt not confirmed. Check the register before retrying.');
      setForm(BLANK_FORM); setOpen(false); await load();
      toast({ title: 'Checklist recorded', description: 'Pending independent review. Not approved, signed or filed as verified evidence.' });
    } catch (e) { setActionError(e.message || 'Unable to confirm checklist.'); }
    finally { setSaving(false); }
  };

  const handleExportRecord = (list, fmt) => {
    try { exportChecklistReference(list, fmt); toast({ title: 'Reference export prepared', description: 'No records changed or filed by export.' }); }
    catch (e) { toast({ title: 'Export failed', description: e.message, variant: 'destructive' }); }
  };

  const editable = list => ['Draft', 'In Progress', 'Under Review', 'Action Required'].includes(list.status) && list.approval_status !== 'Approved';
  const updateItems = async (list, items) => {
    if (!editable(list) || saving) return false;
    setSaving(true);
    try {
      const updated = await base44.entities.Checklist.update(list.id, { items });
      if (updated?.id !== list.id) throw new Error('Checklist update not confirmed.');
      await load(); return true;
    } catch (e) { toast({ title: 'Checklist update failed', description: e.message, variant: 'destructive' }); return false; }
    finally { setSaving(false); }
  };
  const toggleItem = (list, index) => updateItems(list, list.items.map((it, i) => i === index ? { ...it, done: !it.done } : it));
  const addItem = (list, text) => text.trim() && updateItems(list, [...(list.items || []), { text: text.trim(), done: false }]);
  const removeItem = (list, index) => updateItems(list, list.items.filter((_, i) => i !== index));

  const progress = (items) => {
    if (!items || items.length === 0) return 0;
    return Math.round((items.filter((i) => i.done).length / items.length) * 100);
  };

  const exportRegister = async () => {
    const rows = lists;
    downloadCsv(
      'Checklist-Assessment-Evidence-Register.csv',
      [
        { key: 'title', label: 'Assessment / Checklist Title' },
        { key: 'category', label: 'Assessment Type' },
        { key: 'status', label: 'Status' },
        { key: 'outcome', label: 'Outcome' },
        { key: 'recommendations', label: 'Recommendations' },
        { key: 'actions', label: 'Actions' },
        { key: 'reviewer', label: 'Reviewer' },
        { key: 'review_date', label: 'Review Date' },
        { key: 'approved_by', label: 'Approved By' },
        { key: 'digital_signature', label: 'Digital Signature' },
        { key: 'participant_name', label: 'Participant' },
        { key: 'employee_name', label: 'Employee' },
        { key: 'due_date', label: 'Due Date' },
      ],
      rows
    );
  };

  const filteredLists = lists.filter((l) => {
    if (categoryFilter !== 'ALL' && l.category !== categoryFilter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return [l.title, l.category, l.outcome, l.reviewer, l.participant_name, l.employee_name].some((f) =>
      (f || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <ModuleShell
        icon={ClipboardList}
        title="Checklists, Assessments & Evidence Standard"
        subtitle="14 assessment and checklist categories. Record tasks, observations, evidence and follow-up actions for independent review."
        moduleKey="compliance"
        search={<ModuleSearchBar value={query} onChange={setQuery} placeholder="Search assessments, checklists, participants or staff…" />}
        small={[
          ['Assessments & Checklists', lists.length],
          ['Pending review', lists.filter(l => l.approval_status === 'Pending Approval').length],
          ['Historical approval label', lists.filter(l => l.approval_status === 'Approved').length],
          ['14 Standard Categories', 14],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-[10px] font-semibold uppercase tracking-wide">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{loading ? '…' : error ? '—' : value}</p>
          </div>
        ))}
        actions={
          <>
            <Button variant="outline" onClick={exportRegister} disabled={loading || !!error || !lists.length}>
              <Download className="mr-2 h-4 w-4" />
              Export Register (CSV)
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button disabled={loading || !!error}>
                  <Plus className="mr-2 h-4 w-4" /> New Assessment / Checklist
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>New Controlled Assessment / Checklist (14 Standard Categories)</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3 text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Title *</Label>
                      <Input aria-label="Title"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        placeholder="e.g. Home Safety & Evacuation Assessment"
                      />
                    </div>
                    <div>
                      <Label>Assessment / Checklist Category (14 Types) *</Label>
                      <select aria-label="Assessment / Checklist Category (14 Types)"
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        className="mt-1 w-full rounded-md border border-input bg-white px-3 py-2 text-xs font-bold text-[#0A2B6D]"
                      >
                        {ASSESSMENT_14_STANDARD_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <Label>Status</Label>
                      <select aria-label="Status"
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="mt-1 w-full rounded-md border border-input bg-white px-3 py-2 text-xs font-bold text-[#0A2B6D]"
                      >
                        <option value="Draft">Draft</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Under Review">Under Review</option>

                        <option value="Action Required">Action Required</option>

                      </select>
                    </div>
                    <div>
                      <Label>Assessment Outcome</Label>
                      <Input aria-label="Assessment Outcome"
                        value={form.outcome}
                        onChange={(e) => setForm({ ...form, outcome: e.target.value })}
                        placeholder="Record observations, not a compliance declaration"
                      />
                    </div>
                    <div>
                      <Label>Next Review / Due Date</Label>
                      <Input aria-label="Next Review / Due Date"
                        type="date"
                        value={form.due_date}
                        onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Link to Participant Profile</Label>
                      <select aria-label="Link to Participant Profile"
                        value={form.participant_id}
                        onChange={(e) => {
                          const p = participants.find((x) => x.id === e.target.value);
                          setForm({
                            ...form,
                            participant_id: e.target.value,
                            participant_name: p?.full_name || '',
                          });
                        }}
                        className="mt-1 w-full rounded-md border border-input bg-white px-3 py-2 text-xs font-bold text-[#0A2B6D]"
                      >
                        <option value="">Optional — Select Participant</option>
                        {participants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Link to Employee Profile</Label>
                      <select aria-label="Link to Employee Profile"
                        value={form.employee_id}
                        onChange={(e) => {
                          const emp = employees.find((x) => x.id === e.target.value);
                          setForm({
                            ...form,
                            employee_id: e.target.value,
                            employee_name: emp?.full_name || '',
                          });
                        }}
                        className="mt-1 w-full rounded-md border border-input bg-white px-3 py-2 text-xs font-bold text-[#0A2B6D]"
                      >
                        <option value="">Optional — Select Employee</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Recommendations</Label>
                      <Textarea aria-label="Recommendations"
                        rows={2}
                        value={form.recommendations}
                        onChange={(e) => setForm({ ...form, recommendations: e.target.value })}
                        placeholder="Clinical, environmental or operational recommendations..."
                      />
                    </div>
                    <div>
                      <Label>Required Actions</Label>
                      <Textarea aria-label="Required Actions"
                        rows={2}
                        value={form.actions}
                        onChange={(e) => setForm({ ...form, actions: e.target.value })}
                        placeholder="Follow-up actions and assigned owners..."
                      />
                    </div>
                  </div>

                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Review, approval and regulatory compliance must be independently verified. This form records the assessment and evidence only.</p>
                  {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5">
                    <div>
                      <div className="font-bold text-[#0A2B6D]">Evidence Attachment</div>
                      <div className="text-[11px] text-muted-foreground">
                        {form.evidence_name || 'Attach supporting photo, checklist or clinical evidence (stored privately)'}
                      </div>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0A2B6D] px-3 py-1.5 text-xs font-extrabold text-white">
                      <UploadCloud className="h-3.5 w-3.5" />
                      <span>{uploading ? 'Uploading...' : 'Attach Evidence'}</span>
                      <input
                        type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" disabled={saving || uploading}
                        className="hidden"
                        onChange={(e) => handleUploadEvidence(e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  <Button onClick={save} disabled={saving || uploading || !!error || !form.title.trim()}>
                    Save assessment for review
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </>
        }
      >
        {/* 14 Standard Assessment Type Filter Chips */}
        <div className="flex flex-wrap gap-1.5 pb-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold transition ${
              categoryFilter === 'ALL'
                ? 'bg-[#0A2B6D] text-white'
                : 'border border-slate-200 bg-white text-[#0A2B6D]'
            }`}
          >
            All 14 Assessment &amp; Checklist Types
          </button>
          {ASSESSMENT_14_STANDARD_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setCategoryFilter(type)}
              className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold transition ${
                categoryFilter === type
                  ? 'bg-[#5A00D6] text-white'
                  : 'border border-slate-200 bg-white text-[#0A2B6D]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}<Button variant="outline" size="sm" onClick={load}>Retry</Button></div>}
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />
          </div>
        ) : error ? null : filteredLists.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            modulePath="/checklists"
            title="No assessments or checklists match this filter"
            message="Create a checklist or assessment to record observations and evidence for review."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredLists.map((list) => {
              const pct = progress(list.items);
              return (
                <Card key={list.id}>
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge className="bg-[#5A00D6] text-white">{list.category || 'Compliance Checklists'}</Badge>
                          <Badge className="bg-amber-50 text-amber-900">Compliance unverified</Badge>
                          {list.status && <Badge className={statusTone(list.status)}>{list.status} (recorded)</Badge>}
                        </div>
                        <p className="mt-1.5 font-semibold text-base text-[#0A2B6D]">{list.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {[
                            list.participant_name ? `Participant: ${list.participant_name}` : '',
                            list.employee_name ? `Employee: ${list.employee_name}` : '',
                            list.due_date ? `Due ${list.due_date}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <Badge variant="outline">{pct}% items checked</Badge>
                    </div>

                    {/* Assessment Metadata Summary */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs space-y-1">
                      <div>
                        <span className="font-extrabold text-[#0A2B6D]">Outcome: </span>
                        <span>{list.outcome || 'Not assessed'}</span>
                      </div>
                      {list.recommendations && (
                        <div>
                          <span className="font-extrabold text-[#0A2B6D]">Recommendations: </span>
                          <span>{list.recommendations}</span>
                        </div>
                      )}
                      {list.actions && (
                        <div>
                          <span className="font-extrabold text-[#0A2B6D]">Actions: </span>
                          <span>{list.actions}</span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#5A00D6] font-bold">
                        <span>Reviewer: {list.reviewer || 'Not recorded'} ({list.review_date || 'Date not recorded'})</span>
                        <span>Recorded approver: {list.approved_by || 'Not recorded'}</span>
                      </div>
                      {list.evidence_name && (
                        <div className="text-[10.5px] font-extrabold text-[#0072FF]">
                          Evidence Attached: {list.evidence_name}
                        </div>
                      )}
                    </div>

                    {pct > 0 && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {(list.items || []).map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-sm">
                          <Checkbox disabled={!editable(list) || saving} checked={item.done} onCheckedChange={() => toggleItem(list, idx)} />
                          <span className={item.done ? 'flex-1 text-muted-foreground line-through' : 'flex-1'}>
                            {item.text}
                          </span>
                          <button
                            disabled={!editable(list) || saving} onClick={() => removeItem(list, idx)}
                            aria-label="Remove item"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {editable(list) && <AddItemRow onAdd={(text) => addItem(list, text)} />}

                    {/* 4-Format Export & Auto-Filing Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2.5">
                      <span className="text-[10px] font-bold text-[#5A00D6]">
                        Reference export · No filing
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {['pdf', 'excel', 'word', 'csv'].map((fmt) => (
                          <Button
                            key={fmt}
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[10px] font-extrabold uppercase"
                            onClick={() => handleExportRecord(list, fmt)}
                          >
                            {fmt}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </ModuleShell>
    </div>
  );
}

const AddItemRow = ({ onAdd }) => {
  const [text, setText] = useState('');
  return (
    <div className="mt-2 flex gap-2">
      <Input aria-label="Add checklist / assessment item"
        placeholder="Add checklist / assessment item..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={async (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (await onAdd(text)) setText('');
          }
        }}
        className="h-8 text-sm"
      />
      <Button aria-label="Add checklist item"
        size="sm"
        variant="outline"
        onClick={async () => { if (await onAdd(text)) setText(''); }}
      >
        <Check className="h-4 w-4" />
      </Button>
    </div>
  );
};
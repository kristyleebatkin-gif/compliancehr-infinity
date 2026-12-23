import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { recordStatusLog } from '@/lib/statusLog';
import { useAuth } from '@/lib/AuthContext';
import { CERTIFICATE_REVIEW_ROLES, certificateReviewPayload } from '@/lib/certificateReview';
import ModuleShell from '@/components/module/ModuleShell';
import ModuleSearchBar from '@/components/module/ModuleSearchBar';
import StatusBadge from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Plus, Award, Pencil, Download, Trophy, Users, Heart, Sparkles } from 'lucide-react';
import { downloadCsv, fetchAllRecords } from '@/lib/csvExport';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import StaffRecognition from '@/components/staff/StaffRecognition';
import EmployeeJourneyForm from '@/components/profile/EmployeeJourneyForm';
import ParticipantJourneyBox from '@/components/profile/ParticipantJourneyBox';

export default function Certificates() {
  const { user } = useAuth();
  const tenant = user?.tenant_id || user?.data?.tenant_id;
  const canReview = CERTIFICATE_REVIEW_ROLES.includes(user?.role) && !!tenant;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [evidence, setEvidence] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [staffProfiles, setStaffProfiles] = useState([]);
  const [participantProfiles, setParticipantProfiles] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedParticipantId, setSelectedParticipantId] = useState('');
  const [form, setForm] = useState({
    certificate_number: '', staff_id: '', staff_name: '', module_title: '', issue_date: '',
    expiry_date: '', score: '', status: 'Pending Verification', issued_by: ''
  });

  useEffect(() => { setShowForm(false); setItems([]); setStaffProfiles([]); setParticipantProfiles([]); load(); }, [user?.id, tenant]);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      if (!tenant) throw new Error('Select a business first.');
      const [certRows, sList, pList] = await Promise.all([
        fetchAllRecords(base44.entities.Certificate, { tenant_id: tenant }, '-expiry_date'),
        fetchAllRecords(base44.entities.StaffProfile, { tenant_id: tenant }, 'full_name'),
        fetchAllRecords(base44.entities.ParticipantProfile, { tenant_id: tenant }, 'full_name'),
      ]);
      setItems(certRows);
      setStaffProfiles(sList);
      setParticipantProfiles(pList);
      if (sList.length && !selectedStaffId) setSelectedStaffId(sList[0].id);
      if (pList.length && !selectedParticipantId) setSelectedParticipantId(pList[0].id);
    }
    catch (e) { console.error(e); setLoadError(true); setItems([]); setStaffProfiles([]); setParticipantProfiles([]); }
    finally { setLoading(false); }
  };

  const openNew = () => { if (!canReview) return; setSaveError(''); setEvidence(''); setDeclaration(false); setEditing(null); setForm({ certificate_number: '', staff_id: '', staff_name: '', module_title: '', issue_date: '', expiry_date: '', score: '', status: 'Pending Verification', issued_by: '' }); setShowForm(true); };
  const openEdit = (c) => { if (!canReview) return; setSaveError(''); setEvidence(''); setDeclaration(false); setEditing(c); setForm({ ...c, score: c.score ?? '' }); setShowForm(true); };

  const selectStaff = (staffId) => {
    const staff = staffProfiles.find((profile) => profile.id === staffId);
    setForm((current) => ({
      ...current,
      staff_id: staffId,
      staff_name: staff?.full_name || '',
    }));
  };

  const save = async (e) => {
    e.preventDefault();
    if (saving || !canReview) return;
    setSaving(true); setSaveError('');
    try {
      const staff = staffProfiles.find((profile) => profile.id === form.staff_id);
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      const part = (type) => parts.find((p) => p.type === type)?.value;
      const today = `${part('year')}-${part('month')}-${part('day')}`;
      const payload = certificateReviewPayload(form, staff, user, declaration, evidence, editing, today);
      const record = editing ? await base44.entities.Certificate.update(editing.id, payload) : await base44.entities.Certificate.create({ ...payload, tenant_id: tenant });
      if (!record?.id || record.status !== payload.status) throw new Error('Save was not confirmed. Check the register before trying again.');
      setShowForm(false);
      try {
        if (editing) await recordStatusLog('Certificate', { id: editing.id, title: form.certificate_number || form.module_title || '', status: editing.status }, payload.status, user.full_name || user.email, 'Certificate evidence review recorded');
        await base44.functions.invoke('logUserAction', { action: editing ? 'Updated' : 'Created', entity_type: 'Certificate', record_id: record.id, record_title: form.certificate_number || form.module_title });
      } catch { setSaveError('Record saved, but the separate audit log could not be confirmed. Reconcile with the administrator.'); }
      load();
    } catch (err) { setSaveError(err.message || 'Unable to confirm certificate record.'); }
    finally { setSaving(false); }
  };

  const input = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring/40";

  const selectedStaff = staffProfiles.find((s) => s.id === selectedStaffId) || staffProfiles[0] || null;
  const selectedParticipant = participantProfiles.find((p) => p.id === selectedParticipantId) || participantProfiles[0] || null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <ModuleShell
          title="Recognition & My Certificates"
          subtitle="Employee recognition leaderboard, My Certificates register, Staff Journey milestones, and Participant Journey in one unified showcase."
          icon={Award}
          moduleKey="certificates"
          insightModule="certificates"
          tabs={
            <TabsList className="flex flex-wrap gap-1.5 h-auto rounded-xl border-2 border-[#0A2B6D] bg-white p-1.5 shadow-sm">
              <TabsTrigger value="all" className="border border-[#0A2B6D]/40 font-extrabold">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> All Displayed Together
              </TabsTrigger>
              <TabsTrigger value="certificates" className="border border-[#0A2B6D]/40 font-extrabold">
                <Award className="mr-1.5 h-3.5 w-3.5" /> My Certificates ({loading ? '…' : loadError ? '—' : items.length})
              </TabsTrigger>
              <TabsTrigger value="recognition" className="border border-[#0A2B6D]/40 font-extrabold">
                <Trophy className="mr-1.5 h-3.5 w-3.5" /> Recognition &amp; Leaderboard
              </TabsTrigger>
              <TabsTrigger value="staff-journey" className="border border-[#0A2B6D]/40 font-extrabold">
                <Users className="mr-1.5 h-3.5 w-3.5" /> Staff Journey ({staffProfiles.length})
              </TabsTrigger>
              <TabsTrigger value="participant-journey" className="border border-[#0A2B6D]/40 font-extrabold">
                <Heart className="mr-1.5 h-3.5 w-3.5" /> Participant Journey ({participantProfiles.length})
              </TabsTrigger>
            </TabsList>
          }
          search={<ModuleSearchBar value={query} onChange={setQuery} placeholder="Search certificates, staff or modules…" />}
          actions={
            <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#0A2B6D] bg-white p-2 shadow-sm">
              {canReview && <Button className="border-2 border-[#0A2B6D]" onClick={openNew}><Plus className="h-4 w-4 mr-1.5" />Record certificate evidence</Button>}
              <Button variant="outline" className="border-2 border-[#0A2B6D] bg-white font-extrabold text-[#0A2B6D]" onClick={() => downloadCsv('Certificate-Register.csv', [
                { key: 'staff_name', label: 'Staff' }, { key: 'module_title', label: 'Module' },
                { key: 'certificate_number', label: 'Certificate Number' }, { key: 'issue_date', label: 'Issued' },
                { key: 'expiry_date', label: 'Expiry' }, { key: 'score', label: 'Score (%)' },
                { key: 'status', label: 'Status' }, { key: 'issued_by', label: 'Issued By' },
              ], items)} disabled={loading || loadError || items.length === 0}><Download className="h-4 w-4 mr-1.5" />Export CSV</Button>
            </div>
          }
          small={[
            ['My Certificates', items.length],
            ['Marked Current', items.filter((c) => c.status === 'Current').length],
            ['Staff Journeys', staffProfiles.length],
            ['Participant Journeys', participantProfiles.length],
          ].map(([label, value]) => (
            <div key={label} className="border-2 border-[#0A2B6D] bg-white">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#5A00D6]">{label}</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0A2B6D]">{loading ? '…' : loadError ? '—' : value}</p>
            </div>
          ))}
        />

        {/* STAFF JOURNEY & PARTICIPANT JOURNEY SIDE-BY-SIDE SHOWCASE */}
        {(activeTab === 'all' || activeTab === 'staff-journey' || activeTab === 'participant-journey') && (
          <div className={`grid grid-cols-1 gap-4 ${activeTab === 'all' ? 'lg:grid-cols-2' : ''}`}>
            {(activeTab === 'all' || activeTab === 'staff-journey') && (
              <section className="overflow-hidden rounded-2xl border-2 border-[#0A2B6D] bg-white shadow-md">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#0A2B6D] px-4 py-2.5 text-white"
                  style={{ background: 'var(--header-gradient)' }}
                >
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#00C6FF]" />
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/90">Workforce Progression &amp; Milestones</span>
                      <h3 className="text-sm font-extrabold text-white">Staff Journey &amp; Career Milestones</h3>
                    </div>
                  </div>
                  {staffProfiles.length > 0 && (
                    <select
                      aria-label="Select staff member for Staff Journey"
                      value={selectedStaff?.id || ''}
                      onChange={(e) => setSelectedStaffId(e.target.value)}
                      className="rounded-lg border-2 border-white bg-white px-2.5 py-1 text-xs font-extrabold text-[#0A2B6D]"
                    >
                      {staffProfiles.map((s) => (
                        <option key={s.id} value={s.id}>{s.full_name}{s.position ? ` — ${s.position}` : ''}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="p-3 bg-[#F5F0FF]/35">
                  {selectedStaff ? (
                    <div className="rounded-xl border-2 border-[#0A2B6D] bg-white p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#0A2B6D]/20 pb-2">
                        <div>
                          <p className="text-sm font-extrabold text-[#0A2B6D]">{selectedStaff.full_name}</p>
                          <p className="text-xs font-bold text-[#5A00D6]">{selectedStaff.position || selectedStaff.role || 'Staff Member'}</p>
                        </div>
                        <StatusBadge value={selectedStaff.status || 'Active'} />
                      </div>
                      <EmployeeJourneyForm key={selectedStaff.id} profile={selectedStaff} onUpdated={load} />
                    </div>
                  ) : (
                    <p className="p-4 text-xs font-bold text-[#0A2B6D]">No staff profiles available yet.</p>
                  )}
                </div>
              </section>
            )}

            {(activeTab === 'all' || activeTab === 'participant-journey') && (
              <section className="overflow-hidden rounded-2xl border-2 border-[#0A2B6D] bg-white shadow-md">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#0A2B6D] px-4 py-2.5 text-white"
                  style={{ background: 'var(--header-gradient)' }}
                >
                  <div className="flex items-center gap-2">
                    <Heart className="h-4 w-4 text-[#FF6EDB]" />
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/90">Participant Intake &amp; Support Timeline</span>
                      <h3 className="text-sm font-extrabold text-white">Participant Journey &amp; Support Milestones</h3>
                    </div>
                  </div>
                  {participantProfiles.length > 0 && (
                    <select
                      aria-label="Select participant for Participant Journey"
                      value={selectedParticipant?.id || ''}
                      onChange={(e) => setSelectedParticipantId(e.target.value)}
                      className="rounded-lg border-2 border-white bg-white px-2.5 py-1 text-xs font-extrabold text-[#0A2B6D]"
                    >
                      {participantProfiles.map((p) => (
                        <option key={p.id} value={p.id}>{p.full_name}{p.ndis_number ? ` — NDIS ${p.ndis_number}` : ''}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="p-3 bg-[#F5F0FF]/35">
                  {selectedParticipant ? (
                    <div className="rounded-xl border-2 border-[#0A2B6D] bg-white p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0A2B6D]/20 pb-2">
                        <div>
                          <p className="text-sm font-extrabold text-[#0A2B6D]">{selectedParticipant.full_name}</p>
                          <p className="text-xs font-bold text-[#5A00D6]">
                            {[selectedParticipant.support_type || 'NDIS Participant', selectedParticipant.ndis_number && `NDIS: ${selectedParticipant.ndis_number}`].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <StatusBadge value={selectedParticipant.status || 'Active'} />
                      </div>
                      <ParticipantJourneyBox key={selectedParticipant.id} profile={selectedParticipant} />
                    </div>
                  ) : (
                    <p className="p-4 text-xs font-bold text-[#0A2B6D]">No participant profiles available yet.</p>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* RECOGNITION & LEADERBOARD SECTION */}
        {(activeTab === 'all' || activeTab === 'recognition') && (
          <section className="overflow-hidden rounded-2xl border-2 border-[#0A2B6D] bg-white shadow-md">
            <div
              className="border-b-2 border-[#0A2B6D] px-4 py-2.5 text-white"
              style={{ background: 'var(--header-gradient)' }}
            >
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-[#00C6FF]" />
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/90">Employee Recognition, Points &amp; Podium</span>
                  <h3 className="text-sm font-extrabold text-white">Staff Recognition &amp; Achievement Leaderboard</h3>
                </div>
              </div>
            </div>
            <div className="p-3">
              <StaffRecognition />
            </div>
          </section>
        )}

        {/* MY CERTIFICATES REGISTER SECTION */}
        {(activeTab === 'all' || activeTab === 'certificates') && (
          <div className="space-y-4">

      {saveError && <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{saveError}</div>}
      {showForm && canReview && (
        <form onSubmit={save} className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground/70 mb-1.5">Employee Profile *</label>
              <select aria-label="Employee Profile" required value={form.staff_id || ''} onChange={e => selectStaff(e.target.value)} className={input}>
                <option value="">Select employee</option>
                {staffProfiles.map((staff) => <option key={staff.id} value={staff.id}>{staff.full_name}{staff.employee_id ? ` (${staff.employee_id})` : ''}</option>)}
              </select>
            </div>
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Module Title *</label><input aria-label="Module Title" required value={form.module_title} onChange={e => set('module_title', e.target.value)} className={input} /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Certificate Number</label><input aria-label="Certificate Number" value={form.certificate_number} onChange={e => set('certificate_number', e.target.value)} className={input} /></div>
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Actual certificate issuer</label><input aria-label="Actual certificate issuer" value={form.issued_by} onChange={e => set('issued_by', e.target.value)} className={input} /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Issue Date</label><input aria-label="Issue Date" type="date" value={form.issue_date || ''} onChange={e => set('issue_date', e.target.value)} className={input} /></div>
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Expiry Date</label><input aria-label="Expiry Date" type="date" value={form.expiry_date || ''} onChange={e => set('expiry_date', e.target.value)} className={input} /></div>
            <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Score (%)</label><input aria-label="Score (%)" type="number" value={form.score} min={0} max={100} onChange={e => set('score', e.target.value)} className={input} /></div>
          </div>
          <div><label className="block text-sm font-medium text-foreground/70 mb-1.5">Status</label><select aria-label="Status" value={form.status} onChange={e => set('status', e.target.value)} className={input}>{['Pending Verification','Current','Expiring Soon','Expired','Revoked'].map(c => <option key={c}>{c}</option>)}</select></div>
          {form.status !== 'Pending Verification' && <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <label className="block text-sm font-medium" htmlFor="certificate-evidence">Reviewed evidence reference / revocation reason *</label>
            <textarea id="certificate-evidence" required value={evidence} onChange={e => setEvidence(e.target.value)} className={input} rows={3} placeholder="Identify the source document or supervised assessment and the evidence reviewed." />
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={declaration} onChange={e => setDeclaration(e.target.checked)} className="mt-0.5 h-4 w-4" />I independently reviewed the actual evidence or documented revocation reason. I am not certifying my own competency.</label>
            <p className="text-xs text-muted-foreground">This records your manual review; it does not independently authenticate or issue a certificate.</p>
          </div>}
          {editing?.notes && <div className="rounded-lg bg-muted/30 p-3 text-sm whitespace-pre-wrap break-words"><p className="font-medium">Existing review notes</p>{editing.notes}</div>}
          <div className="flex justify-end gap-3"><Button type="button" variant="outline" disabled={saving} onClick={() => setShowForm(false)}>Cancel</Button><Button disabled={saving} type="submit">{saving ? 'Saving…' : 'Save reviewed record'}</Button></div>
        </form>
      )}

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><div className="w-7 h-7 border-4 border-border border-t-foreground rounded-full animate-spin" /></div>
        ) : loadError ? (
          <div role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-amber-900">Certificate and profile records could not be confirmed.<Button variant="outline" size="sm" onClick={load}>Retry</Button></div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground"><Award className="h-8 w-8 mb-2" /><p className="text-sm">No certificate records or review requests</p></div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Staff</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Module</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Issued</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Expiry</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Score</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.filter((c) => !query.trim() || [c.staff_name, c.module_title, c.certificate_number, c.status].some((f) => (f || '').toLowerCase().includes(query.trim().toLowerCase()))).map(c => (
                  <tr key={c.id} className="hover:bg-muted/50">
                    <td className="px-5 py-3.5 text-sm font-medium text-foreground">{c.staff_name}</td>
                    <td className="px-5 py-3.5 text-sm text-muted-foreground">{c.module_title}</td>
                    <td className="px-5 py-3.5 text-sm text-muted-foreground">{c.issue_date ? new Date(c.issue_date).toLocaleDateString() : '—'}</td>
                    <td className="px-5 py-3.5 text-sm text-muted-foreground">{c.expiry_date ? new Date(c.expiry_date).toLocaleDateString() : '—'}</td>
                    <td className="px-5 py-3.5 text-sm text-muted-foreground">{c.score != null && c.score !== "" ? `${c.score}%` : "—"}</td>
                    <td className="px-5 py-3.5"><StatusBadge value={c.status} /></td>
                    <td className="px-5 py-3.5 text-right">
                      {canReview && <button onClick={() => openEdit(c)} aria-label="Review certificate evidence" className="min-h-9 min-w-9 p-2 rounded-lg hover:bg-muted"><Pencil className="h-4 w-4 text-muted-foreground" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
          </div>
        )}
      </Tabs>
    </div>
  );
}
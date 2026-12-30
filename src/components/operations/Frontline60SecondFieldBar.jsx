import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { actorScope, requireSameActor, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';
import { confirmScopedCreate, readScopedRecord } from '@/lib/shiftNoteReviewActions';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import {
  Zap, CheckCircle2, ShieldAlert, Send, Clock, HeartHandshake,
} from 'lucide-react';

export default function Frontline60SecondFieldBar() {
  const [participants, setParticipants] = useState([]);
  const [directoryError, setDirectoryError] = useState('');
  const directoryScope = useRef(null);
  const saveLock = useRef(false);
  const [uncertainSave, setUncertainSave] = useState(false);
  const [preShiftChecks, setPreShiftChecks] = useState({
    ppeAndEnvironmentSafe: false,
    consentAndSupportPlanRead: false,
    medicationAndRiskChecked: false,
  });
  const [form, setForm] = useState({
    participant_name: '',
    goal: '',
    note_summary: '',
    medication_supervised: 'No',
    incident_occurred: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const scope = actorScope(await base44.auth.me());
        if (!scope) throw new Error('Your approved workspace could not be verified.');
        await requireSameActor(base44, scope);
        const page = await readDashboardCollection(options => base44.entities.ParticipantProfile.filter(
          { tenant_id: scope.tenantId }, { fields: ['id', 'full_name', 'tenant_id'], sort: 'full_name', ...options }),
          { pageSize: 50, maxPages: 1 });
        await requireSameActor(base44, scope);
        if (cancelled) return;
        if (page.error || page.items.some(row => row.tenant_id !== scope.tenantId)) throw new Error('Participant directory could not be verified. Open the full shift-note workspace.');
        directoryScope.current = scope;
        setParticipants(page.items);
      } catch {
        if (!cancelled) setDirectoryError('Participant directory could not be verified. Open the full shift-note workspace.');
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const allPreShiftChecked =
    preShiftChecks.ppeAndEnvironmentSafe &&
    preShiftChecks.consentAndSupportPlanRead &&
    preShiftChecks.medicationAndRiskChecked;

  const handleQuickLog = async (e) => {
    e.preventDefault();
    if (saveLock.current || uncertainSave) return;
    const matches = participants.filter(p => p.full_name === form.participant_name.trim());
    if (directoryError || !directoryScope.current || !form.note_summary.trim() || matches.length !== 1) {
      setSaveError('Choose one uniquely matched participant from the verified list, then write what happened.');
      return;
    }
    setSaveError('');
    saveLock.current = true;
    setSubmitting(true);
    setSavedBanner('');
    let attemptedWrite = false;
    try {
      const scope = directoryScope.current;
      const verifyScope = () => requireSameActor(base44, scope);
      await verifyScope();
      const me = await base44.auth.me();
      await readScopedRecord(base44.entities.ParticipantProfile, matches[0].id, scope, verifyScope,
        { full_name: form.participant_name.trim() });
      const now = new Date();
      const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' });
      const timeStr = now.toLocaleTimeString('en-GB', { timeZone: 'Australia/Brisbane', hour: '2-digit', minute: '2-digit' });
      const goalContext = form.goal.trim();
      attemptedWrite = true;
      await confirmScopedCreate({ dao: base44.entities.CommunicationEntry, scope, verifyScope, values: {
        entry_kind: 'Shift Note',
        person_type: 'Participant',
        person_name: form.participant_name.trim(),
        note_type: '60-Second Rapid Field Shift Note',
        goal: goalContext,
        medication_supervised: form.medication_supervised,
        subject: `Rapid Shift Note — ${form.participant_name.trim()} (${todayStr})`,
        body: form.note_summary.trim(),
        issues_concerns: form.incident_occurred ? 'Worker flagged an incident on this shift. A separate incident report is still required.' : 'None reported',
        entry_date: todayStr,
        entry_time: timeStr,
        sender_name: me?.full_name || 'Support Worker',
        sender_email: me?.email || '',
        // Goal context is free text, not a confirmed goal or progress write.
        goal_note_created: false,
      } });
      setForm((f) => ({ ...f, goal: '', note_summary: '', incident_occurred: false }));
      setSavedBanner(goalContext ? 'Shift note saved. Goal progress update not confirmed; review the linked participant goal in the full workspace.' : 'Shift note saved.');
    } catch {
      if (attemptedWrite) {
        setUncertainSave(true);
        setSaveError(UNCONFIRMED_WRITE);
      } else {
        setSaveError('The participant or workspace could not be verified. Your draft has not been submitted.');
      }
    } finally {
      saveLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section
      className="overflow-hidden rounded-2xl border-2 border-[#0A2B6D] shadow-md"
      style={{
        background: 'linear-gradient(165deg, #061A44 0%, #0A2B6D 55%, #141B4D 100%)',
      }}
    >
      <div className="flex flex-col gap-3 border-b border-white/15 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/20">
            <Zap className="h-4 w-4 text-[#00C6FF]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#00C6FF]">
                Support Worker 60-Second Express Field Bar
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300 border border-emerald-400/30">
                <Clock className="h-3 w-3" />
                Zero-Friction Mobile Capture
              </span>
            </div>
            <p className="text-xs font-semibold text-white/85">
              Record a rapid shift note with optional goal context. Confirm goal progress in the full shift-note workspace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/incidents/submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-500"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Report Urgent Incident (24h SIRS/NDIS)</span>
          </Link>
        </div>
      </div>

      <div className="bg-white p-4 space-y-3">
        {/* 3-Toggle Pre-Shift Check */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-[#F0F7FF] px-3.5 py-2.5">
          <span className="text-xs font-extrabold text-[#0A2B6D] flex items-center gap-1.5">
            <HeartHandshake className="h-4 w-4 text-[#0072FF]" />
            Pre-Shift Safety &amp; Consent Verification:
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {[
              { key: 'ppeAndEnvironmentSafe', label: '1. Take-5 Site Safe' },
              { key: 'consentAndSupportPlanRead', label: '2. Support Plan & Consent Checked' },
              { key: 'medicationAndRiskChecked', label: '3. Medication & Risk Controls Active' },
            ].map((item) => (
              <label
                key={item.key}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-extrabold text-[#0A2B6D]"
              >
                <input
                  type="checkbox"
                  checked={preShiftChecks[item.key]}
                  onChange={(e) =>
                    setPreShiftChecks((s) => ({ ...s, [item.key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-sky-300 accent-[#0072FF]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* 60-Second Rapid Shift Note Form */}
        <form onSubmit={handleQuickLog} className="grid grid-cols-1 gap-2.5 md:grid-cols-12 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-extrabold text-[#0A2B6D] mb-1">
              Participant
            </label>
            <input aria-label="Participant"
              type="text"
              list="rapid-participants-list"
              value={form.participant_name}
              onChange={(e) => setForm((f) => ({ ...f, participant_name: e.target.value, goal: '' }))}
              placeholder="Participant name…"
              className="h-9 w-full rounded-lg border border-sky-200 bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0A2B6D]"
            />
            <datalist id="rapid-participants-list">
              {participants.map((p) => (
                <option key={p.id} value={p.full_name} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-extrabold text-[#0A2B6D] mb-1">
              Goal context (optional)
            </label>
            <input aria-label="Goal context (optional)"
              type="text"
              value={form.goal}
              onChange={(e) => setForm((f) => ({ ...f, goal: e.target.value }))}
              placeholder="Goal worked on today…"
              className="h-9 w-full rounded-lg border border-sky-200 bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0A2B6D]"
            />
            <p className="text-[11px] text-muted-foreground">Context only; this does not update the goal register.</p>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-extrabold text-[#0A2B6D] mb-1">
              60-Second Shift Outcome Note
            </label>
            <input aria-label="60-Second Shift Outcome Note"
              type="text"
              required
              value={form.note_summary}
              onChange={(e) => setForm((f) => ({ ...f, note_summary: e.target.value }))}
              placeholder="Supports delivered, participant choice exercised & outcome…"
              className="h-9 w-full rounded-lg border border-sky-200 bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0A2B6D]"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting || uncertainSave || Boolean(directoryError) || !allPreShiftChecked}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0A2B6D] px-3 text-xs font-extrabold text-white transition hover:bg-[#0072FF] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5 text-[#00C6FF]" />
              <span>{submitting ? 'Saving…' : 'Log Shift Note'}</span>
            </button>
          </div>
        </form>

        {directoryError && <p role="alert" className="text-xs font-semibold text-rose-800">{directoryError}</p>}
        {saveError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-800">{saveError}</p>}
        {savedBanner && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}
      </div>
    </section>
  );
}
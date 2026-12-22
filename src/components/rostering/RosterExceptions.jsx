import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { AlertTriangle, UserX, Users, FileWarning, GraduationCap } from 'lucide-react';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import { findUnassigned, findDoubleBookings, findMissingInstructions, findSkillMismatches, findInvalidRosterTimes } from '@/lib/rosterValidation';
import RosterRulesPanel from '@/components/rostering/RosterRulesPanel';
import RosterExceptionTable from '@/components/rostering/RosterExceptionTable';

const label = (s) => `${s.date || '?'} · ${s.start_time || '?'}–${s.end_time || '?'} · ${s.participant_name || 'no participant'}${s.location ? ` · ${s.location}` : ''}`;

// Cross-entity validation panel: configurable rules over shifts — unassigned shifts,
// double-bookings, missing instructions and staff skill mismatches.
// Rules can be switched on/off in the RosterValidationRule register.
export default function RosterExceptions({ shifts = [], onEdit }) {
  const { user } = useRole();
  const tenant = user?.tenant_id || user?.data?.tenant_id;
  const [evidence, setEvidence] = useState({ key: null, state: 'loading' });
  const evidenceKey = user?.id && tenant ? user.id + ':' + tenant : null;
  const evidenceReady = Boolean(evidenceKey && evidence.key === evidenceKey && evidence.state === 'ready');
  const [rules, setRules] = useState(null);
  const [staff, setStaff] = useState([]);
  const [participants, setParticipants] = useState([]);

  const updateRule = (updated) => setRules((prev) => (prev || []).map((r) => (r.id === updated.id ? updated : r)));

  useEffect(() => {
    let live = true;
    setRules(null); setStaff([]); setParticipants([]);
    setEvidence({key:evidenceKey,state:'loading'});
    if(!evidenceKey) return;
    const read = (name, fields) => readDashboardCollection(options=>base44.entities[name].filter(
      {tenant_id:tenant}, {...options,sort:'id',...(fields?{fields}: {})}
    ));
    Promise.all([
      read('RosterValidationRule'),
      read('StaffProfile',['id','tenant_id','full_name','skills']),
      read('ParticipantProfile',['id','tenant_id','full_name','medications_dosage'])
    ]).then(([r,s,p])=>{
      if(!live)return;
      if([r,s,p].some(result=>result.error || result.items.some(item=>item.tenant_id!==tenant))) {
        setEvidence({key:evidenceKey,state:'error'});return;
      }
      setRules(r.items);setStaff(s.items);setParticipants(p.items);setEvidence({key:evidenceKey,state:'ready'});
    }).catch(()=>{if(live)setEvidence({key:evidenceKey,state:'error'});});
    return ()=>{live=false;};
  }, [evidenceKey,tenant]);

  const enabled = (key) => !evidenceReady || !rules || rules.filter((r) => r.rule_key === key).every((r) => r.enabled !== false);

  const unassigned = enabled('unassigned') ? findUnassigned(shifts) : [];
  const doubleBooked = enabled('double_booking') ? findDoubleBookings(shifts) : [];
  const missingInstructions = enabled('missing_instructions') ? findMissingInstructions(shifts) : [];
  const skillMismatches = evidenceReady && enabled('skill_mismatch') ? findSkillMismatches(shifts, staff, participants) : [];

  const group = (icon, title, tone, items, render) => (
    <RosterExceptionTable icon={icon} title={title} tone={tone} items={items} render={render} />
  );

  const invalidTimes = findInvalidRosterTimes(shifts);
  const quiet = evidenceReady && invalidTimes.length === 0 &&  unassigned.length === 0 && doubleBooked.length === 0 && missingInstructions.length === 0 && skillMismatches.length === 0;

  return (
    <SectionCard
      title="Roster exceptions"
      description="Review visible shifts for scheduling and skill warnings. This is not credential or regulatory clearance; adjacent weeks and incomplete records may require further review."
      action={evidenceReady ? <RosterRulesPanel rules={rules} onUpdated={updateRule} /> : undefined}
    >
      {!evidenceReady && <p role="status" className="mb-2 text-sm text-warning">Roster rule and profile evidence {evidence.state==='error'?'could not be fully verified':'is not yet verified'}. Scheduling checks only; skills clearance unknown.</p>}
      {quiet ? (
        <EmptyState icon={AlertTriangle} title="No issues detected by these checks" subtitle="Review eligibility evidence, adjacent shifts and other compliance requirements before release." />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {group(<AlertTriangle className="h-4 w-4 text-danger" />, 'Invalid or missing shift times', 'bg-danger/15 text-danger', invalidTimes,
            (s) => <button className="hover:underline" onClick={() => onEdit?.(s)}>{label(s)}</button>)}
          {group(<UserX className="h-4 w-4 text-warning" />, 'Unassigned shifts', 'bg-warning/15 text-warning', unassigned,
            (s) => <button className="hover:underline" onClick={() => onEdit?.(s)}>{label(s)}</button>)}
          {group(<Users className="h-4 w-4 text-danger" />, 'Double-bookings', 'bg-danger/15 text-danger', doubleBooked,
            (d) => <button className="hover:underline" onClick={() => onEdit?.(d.a)}><span className="font-semibold">{d.a[d.field] || 'Linked profile'}</span> has a potential booking conflict: {label(d.a)} vs {label(d.b)}</button>)}
          {group(<FileWarning className="h-4 w-4 text-brand" />, 'Missing instructions', 'bg-brand/15 text-brand', missingInstructions,
            (s) => <button className="hover:underline" onClick={() => onEdit?.(s)}>{label(s)}</button>)}
          {group(<GraduationCap className="h-4 w-4 text-teal" />, 'Skill or identity review', 'bg-teal/15 text-teal', skillMismatches,
            (s) => <button className="hover:underline" onClick={() => onEdit?.(s)}><span className="font-semibold">{s.employee_name}</span> — confirm profile and appropriate skills for {s.participant_name || "linked participant"}{onEdit ? '' : ''}</button>)}
        </div>
      )}
    </SectionCard>
  );
}
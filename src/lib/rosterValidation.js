// Shared roster validation rules, used by the exceptions panel and weekly sign-off.
import { rosterConflictPairs, findInvalidRosterTimes } from './rosterCollision.js';
export { findInvalidRosterTimes };

// Rule keys match RosterValidationRule.rule_key records (configurable in-app).
export const RULE_KEYS = ['unassigned', 'double_booking', 'missing_instructions', 'skill_mismatch'];

export const findUnassigned = (shifts) =>
  (shifts || []).filter((s) => !s.staff_profile_id && !s.employee_name && s.status !== 'Cancelled');

export const findDoubleBookings = shifts => rosterConflictPairs(shifts);

export const findMissingInstructions = (shifts) =>
  (shifts || []).filter((s) => s.status !== 'Cancelled' && s.participant_name && !s.notes);

// Skill mismatch: flags shifts where the participant's documented support needs
// (e.g. medication support) require a skill the assigned staff member has not recorded.
export const findSkillMismatches = (shifts, staff = [], participants = []) => {
  const profile = (rows, id, name) => {
    const matches = rows.filter(row=>id ? row.id===id : name && row.full_name?.trim().toLowerCase()===name.trim().toLowerCase());
    return matches.length===1 ? matches[0] : null;
  };
  return (shifts || []).filter(s=>{
    if(s.status==='Cancelled' || (!s.staff_profile_id && !s.employee_name) || (!s.participant_id && !s.participant_name)) return false;
    const p=profile(participants || [],s.participant_id,s.participant_name);
    const employee=profile(staff || [],s.staff_profile_id,s.employee_name);
    if(!p || !employee) return true; // unresolved data is a review finding, not clearance
    const needsMedication=String(p.medications_dosage || '').trim()!=='';
    return needsMedication && !String(employee.skills || '').toLowerCase().includes('medication');
  });
};

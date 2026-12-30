import { approvedLeaveForShift, availabilityForDate, findShiftConflicts } from './rostering.js';

// One set of rules for every way a shift can be given to a worker.

// Owner decision: no roster override for absent, expired or unverified screening.
// A deadline, uploaded document or name match is not a verified clearance.
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
const nonempty = value => typeof value === 'string' && Boolean(value.trim());
const exactTenant = (record, tenantId) => Boolean(tenantId && record?.tenant_id === tenantId &&
  (!record.data?.tenant_id || record.data.tenant_id === tenantId));
const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const nextDay = date => new Date(Date.parse(date) + 86400000).toISOString().slice(0,10);

export function screeningProblem(shift, { tenantId, today, staffProfiles, screening } = {}) {
  if (!validDay(today) || !validDay(shift?.date) || !validTime(shift.start_time) ||
      !validTime(shift.end_time) || shift.start_time === shift.end_time)
    return 'Shift date or time could not be verified for worker screening';
  if (!nonempty(shift.staff_profile_id) || !Array.isArray(staffProfiles) || !Array.isArray(screening))
    return 'No linked worker screening evidence could be verified';
  const matches = staffProfiles.filter(person => person.id === shift.staff_profile_id);
  if (matches.length !== 1 || !exactTenant(matches[0], tenantId) ||
      matches[0].full_name !== shift.employee_name || matches[0].status !== 'Active')
    return 'The selected active worker profile could not be verified';
  if (shift.tenant_id && shift.tenant_id !== tenantId) return 'Shift business scope could not be verified';
  const records = screening.filter(row => row.staff_id === shift.staff_profile_id &&
    row.record_type === 'Screening Verification' && row.screening_type === 'NDIS Worker Screening');
  if (!records.length) return 'No worker screening verification is recorded for the linked worker';
  // A newer draft/adverse record or conflicting same-day decision needs reconciliation.
  if (records.some(row => !exactTenant(row,tenantId) || !validDay(row.record_date) || row.record_date > today))
    return 'Worker screening evidence scope or date could not be verified';
  const last = records.map(row => row.record_date).sort().pop();
  const latest = records.filter(row => row.record_date === last);
  if (latest.length !== 1) return 'Conflicting worker screening records need review';
  const record = latest[0];
  if (record.staff_name !== shift.employee_name || !['Verified','Current'].includes(record.status) || !nonempty(record.reviewer) ||
      !nonempty(record.verification_source) || !nonempty(record.verification_reference) ||
      !validDay(record.verification_date) || record.verification_date > today ||
      record.verification_date > shift.date || record.verification_date > record.record_date ||
      !validDay(record.expiry_date) || record.expiry_date < record.verification_date)
    return 'Worker screening is not verified; review the assurance register';
  const endDay = shift.end_time < shift.start_time ? nextDay(shift.date) : shift.date;
  if (record.expiry_date < today || record.expiry_date < endDay)
    return 'Worker screening expires before the shift is complete';
  return null;
}

export function assignmentProblem(shift, context) {
  const { shifts, availability, leaves } = context;
  const name = shift.employee_name;
  if (!name) return null;
  const blocked = screeningProblem(shift, context);
  if (blocked) return blocked;
  if (approvedLeaveForShift(leaves, name, shift.date, shift.start_time, shift.end_time)) return `${name} is on approved leave`;
  if (availabilityForDate(availability, name, shift.start_time, shift.end_time, shift.date) === 'unavailable') return `${name} is recorded as unavailable`;
  const candidate = { ...shift, id: '__candidate__' };
  if (findShiftConflicts([...shifts.filter((s) => s.id !== shift.id), candidate]).has(candidate.id)) return `${name} already has another shift at that time`;
  return null;
}

// Participant support is never dropped: a shift that cannot keep its worker is still created,
// unfilled, and returned with the reason so the team can cover it.
export function splitAssignable(candidates, context) {
  const placed = [...context.shifts];
  const shifts = [], unassigned = [];
  candidates.forEach((shift, index) => {
    const reason = assignmentProblem(shift, { ...context, shifts: placed });
    if (reason) {
      const { employee_name: _name, staff_profile_id: _id, staff_confirmation: _confirmation, ...open } = shift;
      shifts.push(open); unassigned.push({ shift, reason });
    } else {
      shifts.push(shift); placed.push({ ...shift, id: `__placed_${index}__` });
    }
  });
  return { shifts, unassigned };
}

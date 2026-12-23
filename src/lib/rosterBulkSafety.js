import { approvedLeaveForShift, availabilityForDate, findShiftConflicts } from './rostering.js';

// One set of rules for every way a shift can be given to a worker.
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// Owner decision (Nov 2026): a missing or expired worker screening check blocks, with no override.
export function screeningProblem(name, date, screening) {
  const latest = screening.filter((r) => r && same(r.owner, name) && /^\d{4}-\d{2}-\d{2}$/.test(r.due_date || ''))
    .map((r) => r.due_date).sort().pop();
  if (!latest) return `No worker screening check is recorded for ${name}`;
  return latest < date ? `Worker screening for ${name} expires before this shift (${latest})` : null;
}

export function assignmentProblem(shift, { shifts, availability, leaves, screening }) {
  const name = shift.employee_name;
  if (!name) return null;
  const blocked = screeningProblem(name, shift.date, screening);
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

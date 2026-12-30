import { screeningProblem } from '../../base44/shared/workerScreeningContract.ts';
export { screeningProblem };
import { approvedLeaveForShift, availabilityForDate, findShiftConflicts } from './rostering.js';

// One set of rules for every way a shift can be given to a worker.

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

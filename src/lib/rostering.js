// Rostering helpers: time math, overlap checks, recurrence expansion, CSV columns.

export const SERVICE_TYPES = [
  'Personal Care', 'Community Access', 'Domestic Assistance',
  'Transport', 'Respite', 'Social Support', 'Other',
];

export const FUNDING_SOURCES = [
  'NDIS Core Supports', 'NDIS Capacity Building', 'NDIS Capital', 'Private', 'Other',
];

export const SHIFT_STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Missed', 'Cancelled'];

export const SHIFT_CSV_COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'employee_name', label: 'Employee' },
  { key: 'participant_name', label: 'Participant' },
  { key: 'start_time', label: 'Start' },
  { key: 'end_time', label: 'End' },
  { key: 'hours', label: 'Planned Hours' },
  { key: 'service_type', label: 'Service Type' },
  { key: 'funding_source', label: 'Funding' },
  { key: 'location', label: 'Location' },
  { key: 'status', label: 'Status' },
  { key: 'approval_status', label: 'Approval' },
  { key: 'clock_in', label: 'Clock In' },
  { key: 'clock_out', label: 'Clock Out' },
  { key: 'travel_km', label: 'Travel (km)' },
  { key: 'invoiced', label: 'Invoiced' },
  { key: 'notes', label: 'Notes' },
];

export function timeToMinutes(t) {
  if (typeof t !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// Planned hours between two HH:MM times (end < start counts as crossing midnight).
export function shiftHours(start, end) {
  const s = timeToMinutes(start);
  let e = timeToMinutes(end);
  if (s === null || e === null) return 0;
  if (e < s) e += 24 * 60;
  return Math.max(0, (e - s) / 60);
}

export function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  const aS = timeToMinutes(aStart);
  let aE = timeToMinutes(aEnd);
  const bS = timeToMinutes(bStart);
  let bE = timeToMinutes(bEnd);
  if (aS === null || aE === null || bS === null || bE === null) return true; // unknown times -> assume clash
  if (aE === aS || bE === bS) return true; // invalid equal times require review
  if (aE < aS) aE += 24 * 60;
  if (bE < bS) bE += 24 * 60;
  return aS < bE && bS < aE;
}

// Overlapping-shift detection for the rostering calendar.
// Returns a Set of shift ids that clash with another shift for the same staff member:
// same-date overlaps, or an overnight shift spilling into the next day's shift.
export function findShiftConflicts(shifts) {
  const ids = new Set();
  const active = shifts.filter((s) => s.status !== 'Cancelled' && s.employee_name);
  const byStaff = {};
  active.forEach((s) => {
    const key = s.employee_name.toLowerCase();
    (byStaff[key] = byStaff[key] || []).push(s);
  });
  Object.values(byStaff).forEach((list) => {
    list.forEach((a, i) => {
      list.slice(i + 1).forEach((b) => {
        const aSpills = timeToMinutes(a.end_time) !== null && timeToMinutes(a.start_time) !== null && timeToMinutes(a.end_time) < timeToMinutes(a.start_time);
        const bSpills = timeToMinutes(b.end_time) !== null && timeToMinutes(b.start_time) !== null && timeToMinutes(b.end_time) < timeToMinutes(b.start_time);
        const sameDay = a.date === b.date;
        const bNext = b.date === nextDateStr(a.date);
        const aNext = a.date === nextDateStr(b.date);
        const clashes =
          (sameDay && rangesOverlap(a.start_time, a.end_time, b.start_time, b.end_time)) ||
          (bNext && aSpills && a.end_time !== '00:00' && rangesOverlap('00:00', a.end_time, b.start_time, b.end_time)) ||
          (aNext && bSpills && b.end_time !== '00:00' && rangesOverlap('00:00', b.end_time, a.start_time, a.end_time));
        if (clashes) { ids.add(a.id); ids.add(b.id); }
      });
    });
  });
  return ids;
}

function nextDateStr(dateStr) {
  if (!validRosterRange(dateStr, dateStr)) return null;
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Expand a shift occurrence list from repeat_rule/repeat_until (weekly / fortnightly).
export function expandRecurrence(base, rule, until) {
  if (!validRosterRange(base.date, base.date)) throw new Error('Choose a valid shift date.');
  if (!rule || rule === 'none') return [base.date];
  const steps = { daily: 1, weekly: 7, fortnightly: 14 };
  if (!Object.hasOwn(steps, rule) || !validRosterRange(base.date, until)) throw new Error('Choose a valid repeat pattern and end date.');
  const dates = [];
  const day = new Date(base.date + 'T00:00:00Z');
  const end = new Date(until + 'T00:00:00Z');
  while (day <= end) {
    if (dates.length >= 104) throw new Error('A repeating shift can include at most 104 occurrences. Choose an earlier end date.');
    dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + steps[rule]);
  }
  return dates;
}

// Availability status for a staff member on a date, against the planned shift times.
// entries = StaffAvailability records for that date. Returns 'available' | 'unavailable' | 'none'.
export function availabilityForDate(entries, staffName, start, end, date) {
  const startMin = timeToMinutes(start), endMin = timeToMinutes(end);
  if (!staffName || !date || !validRosterRange(date, date) || startMin === null || endMin === null || startMin === endMin) return 'none';
  const segments = endMin < startMin
    ? [[date, startMin, 1440], ...(endMin > 0 ? [[nextDateStr(date), 0, endMin]] : [])]
    : [[date, startMin, endMin]];
  let completelyAvailable = true;
  for (const [day, from, to] of segments) {
    const mine = entries.filter(e => !e.archived && e.staff_name === staffName && e.date === day);
    const interval = e => e.all_day ? [0, 1440] : [timeToMinutes(e.start_time), timeToMinutes(e.end_time)];
    if (mine.some(e => {
      if (e.type !== 'Unavailable') return false;
      const [a, b] = interval(e);
      return a === null || b === null || b <= a || (from < b && a < to);
    })) return 'unavailable';
    if (!mine.some(e => {
      if (e.type !== 'Available' || !e.staff_profile_id) return false;
      const [a, b] = interval(e);
      return a !== null && b !== null && a <= from && b >= to;
    })) completelyAvailable = false;
  }
  return completelyAvailable ? 'available' : 'none';
}

// Leave blocks all calendar dates involved in an assignment. Legacy name-only
// records are conservatively flagged; the identity needs reconciliation.
export function approvedLeaveForShift(leaves, staffName, date, start, end) {
  if (!staffName || !validRosterRange(date, date)) return false;
  const overnight = timeToMinutes(start) !== null && timeToMinutes(end) !== null && timeToMinutes(end) < timeToMinutes(start) && end !== '00:00';
  const last = overnight ? nextDateStr(date) : date;
  return leaves.some(r => r.status === 'Approved' && r.staff_name === staffName && validRosterRange(r.start_date, r.end_date) && r.start_date <= last && r.end_date >= date);
}

export function shiftLabel(s) {
  const time = s.start_time ? `${s.start_time}${s.end_time ? `–${s.end_time}` : ''}` : 'All day';
  return `${s.employee_name || 'Unassigned'}${s.participant_name ? ` → ${s.participant_name}` : ''} · ${time}`;
}
// Date inputs may be temporarily blank or the end may precede the start.
export function validRosterRange(from, to) {
  const valid = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  return valid(from) && valid(to) && from <= to;
}

// Calendar input values are ISO days, not Date instances. Interpret in local
// calendar time rather than parsing YYYY-MM-DD as UTC.
export function rosterCalendarDates(from, to) {
  if (!validRosterRange(from, to)) return null;
  return { from: new Date(from + 'T00:00:00'), to: new Date(to + 'T00:00:00') };
}

export function confirmationCounts(shifts) {
  return shifts.reduce((counts, shift) => {
    if (!shift.employee_name) counts.unassigned += 1;
    else if (shift.staff_confirmation === 'Confirmed') counts.confirmed += 1;
    else if (shift.staff_confirmation === 'Pending Confirmation') counts.pending += 1;
    else if (shift.staff_confirmation === 'Declined') counts.declined += 1;
    else counts.unknown += 1;
    return counts;
  }, { confirmed: 0, pending: 0, declined: 0, unassigned: 0, unknown: 0 });
}

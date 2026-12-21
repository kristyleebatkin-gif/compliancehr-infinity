// Attendance observations are not physical presence, payroll approval or emergency clearance.
export function brisbaneStamp(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute };
}
export const unclosedAttendance = entry => !entry.time_out;
export const currentRollCallStatus = (entry, eventId) => eventId && entry.emergency_event_id === eventId
  ? entry.emergency_accountability_status || 'Unconfirmed' : 'Unconfirmed';
export function rollCallSummary(rows, eventId) {
  const result = { total: rows.length, accounted: 0, missing: 0, unconfirmed: 0 };
  for (const row of rows) {
    const status = currentRollCallStatus(row, eventId);
    if (status === 'Accounted For') result.accounted++;
    else if (status === 'Not Accounted For') result.missing++;
    else result.unconfirmed++;
  }
  return result;
}
export function attendanceElapsed(entry, date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time_in || '') ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
  const start = Date.parse(entry.date + 'T' + entry.time_in + ':00+10:00');
  const finish = Date.parse(date + 'T' + time + ':00+10:00');
  const hours = (finish - start) / 3600000;
  return Number.isFinite(hours) && hours >= 0 && hours <= 24 ? Math.round(hours * 100) / 100 : undefined;
}
export function validateAttendanceSignIn(form) {
  if (!form.visitor_name?.trim() || !form.site?.trim() || !form.digital_signature?.trim()) return 'Enter name, actual site and typed acknowledgement.';
  if (!['ack_privacy','ack_confidentiality','ack_whs','ack_emergency','ack_conditions'].every(key => form[key] === true)) return 'All five acknowledgements must be explicitly confirmed.';
  return '';
}

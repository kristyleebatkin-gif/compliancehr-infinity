// Turns delivered shifts into draft invoice lines. Nothing here saves, sends or approves anything:
// a person reviews every line and price before the draft is saved.

const minutesOf = (value) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** Hours to bill: the smaller of booked and clocked time, less the recorded break. Null when it can't be worked out. */
export function deliveredHours(shift) {
  const start = minutesOf(shift?.start_time);
  const end = minutesOf(shift?.end_time);
  const worked = (Date.parse(shift?.clock_out) - Date.parse(shift?.clock_in)) / 60000;
  if (start === null || end === null || !Number.isFinite(worked) || worked <= 0) return null;
  const booked = end > start ? end - start : end - start + 1440;
  const minutes = Math.min(booked, worked) - Math.max(0, Number(shift.break_minutes) || 0);
  return minutes > 0 ? Math.round((minutes / 60) * 100) / 100 : null;
}

/** Shift ids that already appear on a saved invoice, whatever its status. */
export function invoicedShiftIds(invoices) {
  const ids = new Set();
  for (const invoice of invoices || []) {
    let lines;
    try { lines = JSON.parse(invoice.line_items || '[]'); } catch { lines = null; }
    if (!Array.isArray(lines)) throw new Error(`Invoice ${invoice.invoice_number || ''} can't be read, so double billing can't be ruled out. Fix that invoice first.`);
    for (const line of lines) if (line?.shift_id) ids.add(line.shift_id);
  }
  return ids;
}

/** rows are the server's billing checks for the same period. Returns lines plus every shift left out, with the reason. */
export function linesFromShifts({ shifts, rows, participantId, existing = new Set() }) {
  const checks = new Map((rows || []).map((row) => [row.shift_id, row]));
  const lines = [];
  const skipped = [];
  for (const shift of (shifts || []).filter((s) => participantId && s.participant_id === participantId)) {
    const check = checks.get(shift.id);
    const hours = deliveredHours(shift);
    let reason = '';
    if (shift.invoiced || shift.invoice_id || check?.state === 'complete' || existing.has(shift.id)) reason = 'Already on an invoice';
    else if (!check) reason = 'This shift has not been checked for billing';
    else if (check.state === 'blocked' || check.blockers?.length) reason = check.blockers?.[0]?.label || 'Not ready to bill';
    else if (hours === null) reason = 'Actual start and finish times are missing';
    if (reason) { skipped.push({ shift_id: shift.id, date: shift.date, reason }); continue; }
    const time = `${shift.start_time}–${shift.end_time}`;
    lines.push({
      shift_id: shift.id,
      code: shift.support_item_number || '',
      description: `${shift.service_type || 'Support'} ${shift.date} ${time}`,
      unit: 'hour',
      qty: hours,
      unit_price: Number(shift.billable_rate) > 0 ? Number(shift.billable_rate) : 0,
      service_date: shift.date,
      evidence_reference: `Shift ${shift.id}: ${shift.employee_name || 'worker'}, ${shift.date} ${time}, clocked, approved, service note linked. Rate from roster.`,
    });
  }
  lines.sort((a, b) => a.service_date.localeCompare(b.service_date));
  return { lines, skipped };
}

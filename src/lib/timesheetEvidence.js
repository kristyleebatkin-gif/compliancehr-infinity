import { rosterInterval } from './rosterCollision.js';

// The shift is roster evidence, not a payroll ledger or verified time attestation.
const clock = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
export function timesheetEvidence(shift) {
  const interval=rosterInterval(shift);
  const planned=interval ? (interval[1]-interval[0])/60 : null;
  const start=clock(shift.clock_in), end=clock(shift.clock_out);
  const observed=Number.isFinite(start) && Number.isFinite(end) && end>start ? (end-start)/3600000 : null;
  const issues=[];
  if (!shift.staff_profile_id) issues.push('Employee identity unlinked');
  if (planned===null) issues.push('Invalid roster times');
  if (shift.status==='Completed' && observed===null) issues.push('Missing or invalid clock evidence');
  if (shift.clock_in || shift.clock_out) {
    if (observed===null) issues.push('Clock evidence requires review');
    if (shift.status!=='Completed') issues.push('Clock evidence on non-completed shift');
  }
  if (shift.approval_status!=='Approved') issues.push('Approval not verified');
  return { shiftId:shift.id, staffProfileId:shift.staff_profile_id || '', name:shift.employee_name || 'Unassigned',
    date:shift.date, status:shift.status || 'Unknown', approval:shift.approval_status || 'Unknown',
    start:shift.start_time || '', end:shift.end_time || '', clockIn:shift.clock_in || '', clockOut:shift.clock_out || '',
    planned, observed, issues:[...new Set(issues)].join('; ') };
}
export function groupTimesheetEvidence(shifts) {
  const groups=new Map();
  for (const shift of shifts) {
    const row=timesheetEvidence(shift);
    // A name is never the join key. Each unlinked shift is separately reviewed.
    const key=row.staffProfileId?'staff:'+row.staffProfileId:'shift:'+row.shiftId;
    if (!groups.has(key)) groups.set(key,{key,name:row.name,linked:Boolean(row.staffProfileId),rows:[]});
    groups.get(key).rows.push(row);
  }
  for (const group of groups.values()) {
    if (new Set(group.rows.map(r=>r.name)).size>1) group.name='Linked employee — names differ';
  }
  return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function timesheetWeekEnd(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d=new Date(value+'T00:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==value || d.getUTCDay()!==1) return null;
  d.setUTCDate(d.getUTCDate()+6);
  return d.toISOString().slice(0,10);
}

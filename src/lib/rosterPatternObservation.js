// Timing-only reusable pattern drafts, not shifts or assignment evidence.
// Never copy staff/participant IDs, names, clinical notes, locations or funding.
import {SHIFT_STATUSES, timeToMinutes, shiftHours} from './rostering.js';

const dateOnly = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
export function rosterPatternObservation(rows, from, tenant) {
  if (!dateOnly(from) || typeof tenant !== 'string' || !tenant || tenant === 'shared' || !Array.isArray(rows)) throw new Error('Invalid roster pattern scope.');
  const base=Date.parse(from+'T00:00:00Z'), seen=new Set(),entries=[];
  let skipped=0, hours=0;
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || seen.has(row.id) || row.tenant_id !== tenant || !dateOnly(row.date)) throw new Error('Invalid roster pattern records.');
    seen.add(row.id);
    const offset=(Date.parse(row.date+'T00:00:00Z')-base)/86400000;
    if (!Number.isInteger(offset) || offset<0 || offset>6 || !SHIFT_STATUSES.includes(row.status)) throw new Error('Invalid roster date or status.');
    if (row.status==='Cancelled') {skipped++;continue;}
    const start=timeToMinutes(row.start_time),end=timeToMinutes(row.end_time);
    if (start===null || end===null || start===end) throw new Error('Unconfirmed roster times.');
    const duration=shiftHours(row.start_time,row.end_time);
    const breakMinutes=row.break_minutes;
    if (breakMinutes!=null && (!Number.isSafeInteger(breakMinutes)||breakMinutes<0||breakMinutes>duration*60)) throw new Error('Unconfirmed break duration.');
    entries.push({day_offset:offset,start_time:row.start_time,end_time:row.end_time,...(breakMinutes==null?{}:{break_minutes:breakMinutes})});
    hours+=duration;
  }
  return {entries,hours,skipped};
}

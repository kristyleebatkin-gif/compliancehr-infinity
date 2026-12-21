// Read-time reminder calculations. No emails, writes, synthetic recipients or background scheduling.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : '';
export const emailList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]/) : []).map(normalizeEmail).filter(v => EMAIL_PATTERN.test(v));
export const exactEmail = (v: unknown, email: string) => EMAIL_PATTERN.test(email) && emailList(v).includes(email);
export const auDate = (n: number) => new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(n));
export const hours = 3600000;
export function dateValid(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const n = Date.parse(v+'T00:00:00Z');
  return Number.isFinite(n) && new Date(n).toISOString().slice(0,10) === v;
}
export function localTime(date: unknown, time: unknown): number | null {
  // Queensland AEST is fixed UTC+10, no daylight saving.
  if (!dateValid(date) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const n = Date.parse(date+'T'+time+':00+10:00');
  return Number.isFinite(n) ? n : null;
}
export function shiftEnd(s: any): number | null {
  const start=localTime(s.date,s.start_time), end=localTime(s.date,s.end_time);
  if(start===null || end===null || start===end) return null;
  if(s.clock_out && /^\d{4}-\d{2}-\d{2}T/.test(s.clock_out) && /(?:Z|[+-]\d{2}:\d{2})$/.test(s.clock_out)) {
    const actual=Date.parse(s.clock_out);
    if(Number.isFinite(actual) && actual>=start-hours*12 && actual<=start+hours*48) return actual;
    return null;
  }
  return end<start?end+24*hours:end;
}
export function shiftNoteStage(s: any, now: number): number | null {
  if(s.status !== 'Completed') return null;
  const end=shiftEnd(s);
  if(end===null || now-end<15*60000) return null;
  if(now-end>=48*hours) return 48;
  if(now-end>=24*hours) return 24;
  return 15;
}
export function uniqueProfile(profiles: any[], email: string) {
  const matches=profiles.filter(p=>normalizeEmail(p.email)===email);
  return matches.length===1?matches[0]:null;
}
export function shiftBelongsTo(s: any, profile: any, type: 'worker'|'participant') {
  if(!profile?.id || !profile.full_name) return false;
  return type==='worker' ? s.staff_profile_id===profile.id && s.employee_name===profile.full_name :
    s.participant_id===profile.id && s.participant_name===profile.full_name;
}
export function taskDueStatus(t:any,today:string,soon:string):'overdue'|'due'|'assigned'|'review'|null {
  if(t.archived===true || ['Completed','Cancelled','Finalised'].includes(t.status)) return null;
  if(t.status==='Pending Approval') return 'review';
  if(dateValid(t.due_date)) return t.due_date<today?'overdue':t.due_date<=soon?'due':'assigned';
  return 'assigned';
}
export function expiryDue(r:any,today:string,soon:string):boolean {
  return !['Archived','Revoked'].includes(r.status) && dateValid(r.expiry_date) && r.expiry_date<=soon;
}

// Read-time reminder calculations. No emails, writes, synthetic recipients or background scheduling.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : '';
export const emailList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]/) : []).map(normalizeEmail).filter(v => EMAIL_PATTERN.test(v));
export const exactEmail = (v: unknown, email: string) => EMAIL_PATTERN.test(email) && emailList(v).includes(email);
export const auDate = (n: number) => {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(n));
  const part=(type:string)=>parts.find(p=>p.type===type)?.value;
  return part('year')+'-'+part('month')+'-'+part('day');
};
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
const absent = (value: unknown) => value === undefined || value === null || value === '';
// Accept an explicit timezone and a real calendar date/time, never Date.parse's
// normalization of impossible dates or a supplied but unrecognized clock value.
export function strictClockInstant(value: unknown): number | null {
  if(typeof value!=='string')return null;
  const match=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d{1,3})?(Z|([+-])(\d{2}):([0-5]\d))$/.exec(value);
  if(!match||!dateValid(match[1]))return null;
  if(match[5]!=='Z'&&(Number(match[7])>14||(Number(match[7])===14&&match[8]!=='00')))return null;
  const parsed=Date.parse(value);
  return Number.isFinite(parsed)?parsed:null;
}
export function shiftEndEvidence(s: any): {end:number,basis:'clock-out'|'scheduled'} | null {
  const start=localTime(s?.date,s?.start_time), end=localTime(s?.date,s?.end_time);
  if(start===null||end===null||start===end)return null;
  if(!absent(s.clock_out)){
    const actual=strictClockInstant(s.clock_out);
    const clockIn=absent(s.clock_in)?start:strictClockInstant(s.clock_in);
    if(actual===null||clockIn===null||clockIn<start-hours*12||clockIn>start+hours*48||actual<=clockIn||actual>start+hours*48)return null;
    return {end:actual,basis:'clock-out'};
  }
  // A completed legacy shift can use the scheduled end only when no actual
  // clock-out was supplied. This is an estimate, not attendance evidence.
  return {end:end<start?end+24*hours:end,basis:'scheduled'};
}
export function shiftEnd(s:any):number|null {
  return shiftEndEvidence(s)?.end??null;
}
export type ShiftNoteTiming =
  | {state:'not-applicable'|'unavailable',stage:null}
  | {state:'pending',stage:null,basis:'clock-out'|'scheduled',end:number}
  | {state:'due',stage:15|24|48,basis:'clock-out'|'scheduled',end:number};
export function shiftNoteTiming(s:any,now:number):ShiftNoteTiming {
  if(s?.status!=='Completed')return {state:'not-applicable',stage:null};
  const evidence=shiftEndEvidence(s);
  if(!Number.isFinite(now)||!evidence||evidence.end>now)return {state:'unavailable',stage:null};
  const elapsed=now-evidence.end;
  if(elapsed<15*60000)return {state:'pending',stage:null,...evidence};
  return {state:'due',stage:elapsed>=48*hours?48:elapsed>=24*hours?24:15,...evidence};
}
export function shiftNoteStage(s:any,now:number):number|null {
  return shiftNoteTiming(s,now).stage;
}
export function exactTenantIdentity(record:any,tenant:string):boolean {
  const top=record?.tenant_id,nested=record?.data?.tenant_id;
  return Boolean(tenant&&(!absent(top)||!absent(nested))&&(absent(top)||top===tenant)&&(absent(nested)||nested===tenant));
}
export function verifiedReminderMembership(members:any[],id:string,tenant:string,today:string):boolean {
  if(!id||!dateValid(today))return false;
  const matching=members.filter(m=>m?.user_id===id&&m?.tenant_id===tenant&&exactTenantIdentity(m,tenant)&&m.status==='Active');
  if(matching.length!==1)return false;
  const m=matching[0];
  return (absent(m.starts_on)||(dateValid(m.starts_on)&&m.starts_on<=today))&&
    (absent(m.ends_on)||(dateValid(m.ends_on)&&m.ends_on>=today));
}
export function reminderOrganisation(account:any):string|null|undefined {
  const top=account?.organisation_id,nested=account?.data?.organisation_id;
  if(!absent(top)&&!absent(nested)&&top!==nested)return undefined;
  const id=absent(top)?nested:top;
  return absent(id)?null:typeof id==='string'&&id.trim()===id&&id.length>0?id:undefined;
}
export function uniqueProfile(profiles: any[], email: string) {
  if(!EMAIL_PATTERN.test(email))return null;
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

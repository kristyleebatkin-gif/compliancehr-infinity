// Date-aware roster collision checks. IDs take precedence; a matching legacy
// name without an ID is a potential match requiring reconciliation, not proof.
const normalName = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const time = value => {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h,m] = value.split(':').map(Number); return h*60+m;
};
function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(value+'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === value ? ms / 86400000 : null;
}
export function rosterInterval(shift) {
  const d=day(shift.date), s=time(shift.start_time), e=time(shift.end_time);
  if (d===null || s===null || e===null || s===e) return null;
  return [d*1440+s,d*1440+e+(e<s?1440:0)];
}
export function rosterIdentityMatch(a,b,field) {
  if (a.tenant_id && b.tenant_id && a.tenant_id!==b.tenant_id) return false;
  const id = field==='employee_name'?'staff_profile_id':'participant_id';
  if (a[id] && b[id]) return a[id]===b[id];
  return Boolean(normalName(a[field]) && normalName(a[field])===normalName(b[field]));
}
export function rosterCollision(a,b) {
  const x=rosterInterval(a), y=rosterInterval(b);
  if (!x || !y) {
    const d=day(a.date), e=day(b.date);
    return d===null || e===null || Math.abs(d-e)<=1;
  }
  return x[0]<y[1] && y[0]<x[1];
}
export function rosterConflictPairs(shifts, fields=['employee_name','participant_name']) {
  const active=(shifts || []).filter(s=>s.status!=='Cancelled');
  const pairs=[];
  for (let i=0;i<active.length;i++) for (let j=i+1;j<active.length;j++) {
    const a=active[i], b=active[j];
    if (a.id && a.id===b.id) continue;
    if (!rosterCollision(a,b)) continue;
    for (const field of fields) if(rosterIdentityMatch(a,b,field)) pairs.push({field,a,b});
  }
  return pairs;
}
export const findInvalidRosterTimes = shifts => (shifts || []).filter(s=>s.status!=='Cancelled' && !rosterInterval(s));

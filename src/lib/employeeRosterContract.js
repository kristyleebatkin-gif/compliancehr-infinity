// Staged client contract for the canonical employee roster endpoint. This helper
// is intentionally not imported by legacy callers until the coordinated cutover.
// No fallback to a direct entity register, name query, or legacy response.
export const EMPLOYEE_ROSTER_CONTRACT = 'canonical-roster-v1';
const validId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v) && v !== '__unlinked__';
function ownValue(user,key) {
  const top=user?.[key], nested=user?.data?.[key];
  return top && nested && top!==nested ? null : top || nested;
}
export function employeeRosterScope(user) {
  const tenant_id=ownValue(user,'tenant_id'), staff_profile_id=ownValue(user,'personal_staff_profile_id');
  return user?.role==='Employee' && user.account_status==='Active' && user.access_approved===true &&
    validId(user.id) && validId(tenant_id) && validId(staff_profile_id) ? {user_id:user.id,tenant_id,staff_profile_id} : null;
}
const sameScope=(a,b)=>!!(a&&b&&a.user_id===b.user_id&&a.tenant_id===b.tenant_id&&a.staff_profile_id===b.staff_profile_id);
export function requireCanonicalRosterResponse(data,scope,action,shiftId) {
  if (!scope || data?.contract!==EMPLOYEE_ROSTER_CONTRACT || data.scope?.tenant_id!==scope.tenant_id ||
      data.scope?.staff_profile_id!==scope.staff_profile_id || data.error) throw new Error('Verified roster access is unavailable. Contact your coordinator; do not rely on an unverified roster.');
  if (action==='list') {
    const ids=new Set();
    if (!Array.isArray(data.items) || typeof data.has_more!=='boolean' || (data.has_more && typeof data.next_cursor!=='string') ||
        data.items.some(r=>!validId(r?.id)||ids.has(r.id)||!ids.add(r.id)||!Array.isArray(r.action_permissions)||r.action_permissions.some(a=>!['confirm','start','finish'].includes(a)))) throw new Error('Roster page could not be confirmed.');
  } else if (data.success!==true || data.shift_id!==shiftId ||
      (!data.already_recorded && data.action!==action) || (data.already_recorded && action!=='confirm')) throw new Error('Attendance action was not confirmed. Refresh and record actual clock times with your coordinator before retrying.');
  return data;
}
export async function invokeCanonicalEmployeeRoster(base44, user, action, args, getCurrentUser) {
  const scope=employeeRosterScope(user);
  if (!scope || !sameScope(scope,employeeRosterScope(getCurrentUser()))) throw new Error('Approved roster identity is required.');
  if (!['list','confirm','start','finish'].includes(action)) throw new Error('Unsupported roster action.');
  const { from,to,participant_id,cursor,shift_id }=args||{};
  const payload=action==='list' ? {from,to,participant_id,cursor} : {shift_id};
  const result=await base44.functions.invoke('employeeRoster',{...payload,action,tenant_id:scope.tenant_id,contract:EMPLOYEE_ROSTER_CONTRACT});
  if (!sameScope(scope,employeeRosterScope(getCurrentUser()))) throw new Error('Roster account changed. Refresh before retrying.');
  return requireCanonicalRosterResponse(result?.data,scope,action,shift_id);
}

// UI-only safety for the still-active legacy employeeRoster API.
// This does not replace server authorisation, stable-ID migration or native RLS.
export const ROSTER_UNAVAILABLE = 'Your roster could not be confirmed. Refresh or contact your coordinator.';
export const ATTENDANCE_UNCONFIRMED = 'The attendance action could not be confirmed. Record your actual times and contact your coordinator before retrying.';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value) && value !== '__unlinked__';
const conflict = (user, field) => Boolean(user?.[field] && user?.data?.[field] && user[field] !== user.data[field]);
export function legacyRosterUiScope(user) {
  if (user?.role !== 'Employee' || user.account_status !== 'Active' || user.access_approved !== true ||
      !validId(user.id) || conflict(user, 'tenant_id') || conflict(user, 'personal_staff_profile_id')) return null;
  const tenantId = user.tenant_id || user.data?.tenant_id;
  const rawProfileId = user.personal_staff_profile_id || user.data?.personal_staff_profile_id || '';
  const profileId = rawProfileId === '__unlinked__' ? '' : rawProfileId;
  // Legacy API can verify an employee by email when the stable profile link is absent.
  // Do not add a frontend-only requirement that prevents access before migration.
  return validId(tenantId) && (!profileId || validId(profileId)) ? { userId: user.id, tenantId, profileId } : null;
}
export function sameLegacyRosterScope(a, b) {
  return Boolean(a && b && a.userId === b.userId && a.tenantId === b.tenantId && a.profileId === b.profileId);
}
export function validLegacyRosterDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function legacyRosterActionAllowed(shift, action) {
  if (!validId(shift?.id) || !validLegacyRosterDate(shift.date)) return false;
  // If a later server includes permissions, never ignore them.
  if (shift.action_permissions !== undefined &&
      (!Array.isArray(shift.action_permissions) || !shift.action_permissions.includes(action))) return false;
  if (action === 'finish') return shift.status === 'In Progress';
  if (shift.status !== 'Scheduled' || shift.staff_confirmation === 'Declined') return false;
  return action === 'start' || (action === 'confirm' && shift.staff_confirmation !== 'Confirmed');
}
export function requireLegacyRosterPage(data) {
  const ids = new Set();
  if (!data || data.error || !Array.isArray(data.items) || typeof data.has_more !== 'boolean' ||
      (data.has_more && (typeof data.next_cursor !== 'string' || !data.next_cursor.trim())) ||
      data.items.some(s => !validId(s?.id) || ids.has(s.id) || !ids.add(s.id) ||
        !validLegacyRosterDate(s.date) || typeof s.status !== 'string' || !s.status.trim())) {
    throw new Error(ROSTER_UNAVAILABLE);
  }
  return data;
}
export function requireLegacyRosterPages(pages) {
  if (!Array.isArray(pages) || !pages.length) throw new Error(ROSTER_UNAVAILABLE);
  const ids = new Set();
  const rows = pages.flatMap(page => requireLegacyRosterPage(page).items);
  if (rows.some(row => ids.has(row.id) || !ids.add(row.id))) throw new Error(ROSTER_UNAVAILABLE);
  return rows;
}
export async function invokeLegacyRoster(base44, scope, getCurrentUser, action, args) {
  const message = action === 'list' ? ROSTER_UNAVAILABLE : ATTENDANCE_UNCONFIRMED;
  const assertScope = () => {
    if (!sameLegacyRosterScope(scope, legacyRosterUiScope(getCurrentUser()))) throw new Error(message);
  };
  if (!['list', 'start', 'finish', 'confirm'].includes(action)) throw new Error(message);
  assertScope();
  const response = await base44.functions.invoke('employeeRoster', { ...args, action, tenant_id: scope.tenantId });
  assertScope();
  if (action === 'list') return requireLegacyRosterPage(response?.data);
  if (response?.data?.error || response?.data?.success !== true) throw new Error(ATTENDANCE_UNCONFIRMED);
  // A legacy success response is not a durable attendance receipt.
  return response.data;
}
export function legacyAttendanceReadback(rows, shiftId, action) {
  const matches = Array.isArray(rows) ? rows.filter(row => row.id === shiftId) : [];
  if (matches.length !== 1) return false;
  const shift = matches[0];
  const instant = value => typeof value === 'string' && /T\d{2}:\d{2}/.test(value) && Number.isFinite(Date.parse(value));
  if (action === 'confirm') return shift.staff_confirmation === 'Confirmed';
  if (action === 'start') return shift.status === 'In Progress' && instant(shift.clock_in);
  if (action === 'finish') return shift.status === 'Completed' && instant(shift.clock_out);
  return false;
}

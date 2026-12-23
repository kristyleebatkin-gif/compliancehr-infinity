// Shared read models for notification and tracker truth. No writes or external sends.
export function trackerActor(user) {
  const tenant = user?.tenant_id || user?.data?.tenant_id;
  if (!user?.id || typeof tenant !== 'string' || !tenant.trim() || !user.role || user.account_status !== 'Active' || user.access_approved !== true) return null;
  if (user.tenant_id && user.data?.tenant_id && user.tenant_id !== user.data.tenant_id) return null;
  const organisation = user?.organisation_id || user?.data?.organisation_id || null;
  if (user.organisation_id && user.data?.organisation_id && user.organisation_id !== user.data.organisation_id) return null;
  return { tenant, userId: user.id, role: user.role, organisation };
}
export function trackerDate(now = Date.now(), days = 0) {
  if (!Number.isFinite(now) || !Number.isInteger(days)) throw new Error('Invalid tracker date');
  const date = new Date(now + days * 86400000);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid tracker date');
  const parts = new Intl.DateTimeFormat('en-AU', {timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const part = kind => parts.find(p => p.type === kind)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}
export function countEvidence(result) {
  if (result?.status !== 'fulfilled') return null;
  const value = typeof result.value === 'number' ? result.value : result.value?.count;
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
const ROUTE_ALIASES = {'/rostering':'/roster','/volunteering-placements':'/volunteers','/key-contacts':'/contacts','/community-referral':'/referrals','/msds':'/equipment-manuals'};
export function moduleRoute(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s%]/.test(value.split(/[?#]/)[0])) return null;
  const path = value.split(/[?#]/)[0];
  // Reject traversal rather than guessing whether a notification belongs to this module.
  if (path.split('/').some(segment => segment === '.' || segment === '..')) return null;
  const route = '/' + path.split('/')[1];
  return ROUTE_ALIASES[route] || route;
}
export function scopedNotificationPage(page, scope, path, limit = 50) {
  const rows = Array.isArray(page) ? page : page?.items;
  if (!scope || !Array.isArray(rows)) throw new Error('Notification source unavailable');
  const ids = new Set();
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id) || row.tenant_id !== scope.tenant || (row.organisation_id && scope.organisation && row.organisation_id !== scope.organisation) || row.recipient_id !== scope.userId || row.read !== false) throw new Error('Notification scope unavailable');
    ids.add(row.id);
  }
  const route = moduleRoute(path);
  return { items: route ? rows.filter(n => moduleRoute(n.action_url) === route) : [],
    partial: Boolean(page?.next_cursor || page?.has_more === true || rows.length >= limit) };
}

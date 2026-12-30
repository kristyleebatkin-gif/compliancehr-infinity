import { readDashboardCollection } from './dashboardRecords.js';
import { brisbaneStamp } from './attendanceIntegrity.js';

// Only roles with read access to every included register can prepare this
// internal aggregate. Navigation permission and entity RLS remain necessary.
const REVIEW_ROLES = new Set(['admin', 'Provider Administrator', 'Compliance Manager']);
const PAGE_SIZE = 100;
const MAX_PAGES = 20;
export const AUDIT_REVIEW_LIMITATION = 'Internal review only. Counts are of records matching the stated filters, not regulatory compliance or independently verified evidence. No personal records or unscoped legal requirements are exported. Not an audit-ready package or external submission.';

export function auditSummaryScope(user) {
  const id = user?.id;
  const top = user?.tenant_id;
  const nested = user?.data?.tenant_id;
  const tenantId = top || nested;
  if (user?.platform_access_scope === 'metadata_owner' || user?.data?.platform_access_scope === 'metadata_owner' ||
      user?.account_status !== 'Active' || user?.access_approved !== true || !REVIEW_ROLES.has(user?.role) ||
      typeof id !== 'string' || !id.trim() || typeof tenantId !== 'string' || !tenantId.trim() ||
      (top && nested && top !== nested)) return null;
  return { id, tenantId, role: user.role };
}
export const auditScopeMatches = (expected, current) => Boolean(expected && current &&
  expected.id === current.id && expected.tenantId === current.tenantId && expected.role === current.role);

function reviewQueries(now) {
  const today = brisbaneStamp(now).date;
  const d = new Date(today + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 90);
  const through = d.toISOString().slice(0, 10);
  const expired = { expiry_date: { $lt: today, $ne: null } };
  const expiring = { expiry_date: { $gte: today, $lte: through } };
  const notArchived = { status: { $ne: 'Archived' } };
  return [
    ['Staff document expiries', 'EmployeeDocument', { ...expired, ...notArchived }, 'Expiry date before ' + today + '; not archived'],
    ['Staff documents expiring', 'EmployeeDocument', { ...expiring, ...notArchived }, 'Expiry date ' + today + ' through ' + through + '; not archived'],
    ['Participant document expiries', 'ParticipantDocument', expired, 'Expiry date before ' + today],
    ['Participant documents expiring', 'ParticipantDocument', expiring, 'Expiry date ' + today + ' through ' + through],
    ['Open corrective action records', 'QualityItem', { type: 'Corrective Action', status: { $in: ['New', 'In Progress'] } }, 'Corrective Action; New or In Progress'],
    ['Training records with expiry due', 'TrainingCompletion', { expiry_date: { $lte: through, $ne: null } }, 'Recorded expiry date through ' + through],
    ['Open incident records', 'Incident', { status: { $in: ['Reported', 'Under Investigation', 'Action Required'] } }, 'Reported, Under Investigation or Action Required'],
    ['Checklist entries', 'ComplianceChecklistEntry', {}, 'All entries; not necessarily complete'],
    ['Policy reviews due', 'Policy', { review_date: { $lte: through, $ne: null } }, 'Recorded review date through ' + through],
    ['Active staff profiles', 'StaffProfile', { status: 'Active' }, 'Recorded status Active; no unique-person or eligibility guarantee'],
    ['Active participant profiles', 'ParticipantProfile', { status: 'Active' }, 'Recorded status Active; no unique-person or care entitlement guarantee'],
  ];
}

// Confirm exact, bounded register coverage using only ID/tenant metadata.
export async function verifiedAuditRegisterCount(entities, scope, ensureCurrentScope, entityName, filters = {}) {
  if (!scope?.tenantId || typeof ensureCurrentScope !== 'function' || !ensureCurrentScope()) throw new Error('Review access cannot be verified.');
  const dao = entities[entityName];
  const query = { ...filters, tenant_id: scope.tenantId };
  const count = await dao.count(query);
  if (!Number.isSafeInteger(count) || count < 0 || count > PAGE_SIZE * MAX_PAGES) throw new Error('Register count is unavailable or exceeds the safe review limit.');
  const result = await readDashboardCollection(async options => {
    if (!ensureCurrentScope()) throw new Error('Review access changed.');
    return dao.filter(query, { ...options, sort: 'id', fields: ['id', 'tenant_id'] });
  }, { pageSize: PAGE_SIZE, maxPages: MAX_PAGES });
  if (result.error || result.items.length !== count || result.items.some(row => row.tenant_id !== scope.tenantId)) throw new Error('Register read not fully confirmed for this business.');
  if (!ensureCurrentScope()) throw new Error('Review access changed.');
  return count;
}

// Existing internal summary remains all-or-nothing and aggregate only.
export async function collectAuditReviewSummary(entities, scope, ensureCurrentScope, now = new Date()) {
  if (!scope?.tenantId || typeof ensureCurrentScope !== 'function') throw new Error('Review access cannot be verified.');
  const rows = [];
  for (const [metric, entityName, filters, selection] of reviewQueries(now)) {
    const count = await verifiedAuditRegisterCount(entities, scope, ensureCurrentScope, entityName, filters);
    rows.push({ metric, selection, count, generatedAt: now.toISOString(), limitation: AUDIT_REVIEW_LIMITATION });
  }
  // LegalRequirement is deliberately excluded because its existing schema is
  // platform-global, not tenant-scoped. Do not infer business review dates.
  return rows;
}

import { hasApprovedAccess } from './appAccess.ts';
export const SAFETY_REVIEW_ROLES = ['admin', 'Provider Administrator', 'Compliance Manager', 'Administration'];
const REPORT_ROLES = [...SAFETY_REVIEW_ROLES, 'Support Worker', 'Employee', 'Participant'];
export function approvedSafetyActor(user: any, tenant: string, requested: unknown, review = false) {
  return !!(tenant && requested === tenant && user?.id && user.account_status === 'Active' && user.access_approved === true && hasApprovedAccess(user) && (review ? SAFETY_REVIEW_ROLES : REPORT_ROLES).includes(user.role));
}
export async function safetyPages(dao: any, query: any = {}, sort = '-created_date') {
  const rows: any[] = [], ids = new Set(), cursors = new Set();
  let cursor: string | undefined;
  for (let index = 0; index < 40; index++) {
    const page = await dao.filter(query, { sort, limit: 100, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(page?.items)) throw new Error('Register read unavailable.');
    for (const row of page.items) {
      if (!row?.id || ids.has(row.id)) throw new Error('Duplicate or malformed register record.');
      ids.add(row.id); rows.push(row);
    }
    if (!page.next_cursor) {
      if (page.has_more) throw new Error('Incomplete register page.');
      return rows;
    }
    if (typeof page.next_cursor !== 'string' || cursors.has(page.next_cursor)) throw new Error('Invalid register cursor.');
    cursor = page.next_cursor; cursors.add(cursor);
  }
  throw new Error('Register exceeds the safe read limit; refine the selection.');
}
export async function safetyRecord(entities: any, entity: string, id: string, user: any) {
  const record = await entities[entity].get(id);
  if (!record?.id || (!SAFETY_REVIEW_ROLES.includes(user.role) && record.created_by_id !== user.id)) throw new Error('Record unavailable or not owned by this account.');
  return record;
}
export async function ensureLinked(dao: any, query: any, payload: any) {
  const rows = await safetyPages(dao, query);
  if (rows.length > 1) throw new Error('Multiple linked records exist; reconcile in the original register.');
  if (rows.length === 1) return { record: rows[0], created: false };
  const record = await dao.create({ ...payload, ...query });
  if (!record?.id || Object.entries(query).some(([key,value]) => record[key] !== value)) throw new Error('Linked record receipt not confirmed. Review the original register before retrying.');
  return { record, created: true };
}
export function brisbaneCalendarDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year','month','day'].map(k => parts.find(p => p.type === k)?.value).join('-');
}
export async function prepareIncidentFollowUp(entities: any, user: any, id: string) {
  if (!SAFETY_REVIEW_ROLES.includes(user.role)) throw new Error('Incident reviewer access required.');
  const incident = await safetyRecord(entities, 'Incident', id, user);
  if (['Resolved', 'Closed'].includes(incident.status)) throw new Error('Review or reopen the incident before preparing new follow-up.');
  const actor = user.full_name || user.email || user.id;
  const title = 'Incident follow-up: ' + (incident.incident_id || incident.id);
  const priority = ['High','Critical'].includes(incident.severity) ? 'High' : 'Medium';
  const date = brisbaneCalendarDate();
  const quality = await ensureLinked(entities.QualityItem, { source_type: 'Incident', source_record_id: incident.id }, {
    title, type: 'Corrective Action', source: 'Incident', status: 'New', priority, raised_by: actor, raised_date: date,
    description: 'Review the linked incident, determine corrective actions and assess risk in the original registers.',
  });
  // Sequential receipts allow a later retry to reuse a successful first write.
  const improvement = await ensureLinked(entities.ImprovementAction, { linked_entity_type: 'Incident', linked_entity_id: incident.id }, {
    title, source: 'Incident Reviews', status: 'Identified', priority, date_identified: date, identified_by: actor,
    description: 'Review the linked incident and document the agreed improvement and evidence.',
  });
  return { success: true, quality_id: quality.record.id, improvement_id: improvement.record.id, created: Number(quality.created) + Number(improvement.created) };
}

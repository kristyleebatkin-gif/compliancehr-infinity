const ROLES = {
  Incident: ['admin', 'Provider Administrator', 'Compliance Manager', 'Administration'],
  Risk: ['admin', 'Provider Administrator', 'Compliance Manager', 'Administration'],
  Feedback: ['admin', 'Provider Administrator', 'Compliance Manager', 'Administration'],
  DataBreach: ['admin', 'Provider Administrator'],
};
const PATHS = { Incident: '/incidents', Risk: '/risks', Feedback: '/feedback', DataBreach: '/documents' };
const exactTenant = (record) => {
  const top = record?.tenant_id;
  const nested = record?.data?.tenant_id;
  if (top && nested && top !== nested) return null;
  const tenant = top || nested;
  return typeof tenant === 'string' && tenant.trim() && !['shared', '__metadata_owner__'].includes(tenant) ? tenant : null;
};
export function routedAlertMessage(entity, message) {
  if (entity === 'Incident') return 'Incident recorded. Open the authorised incident register to review.';
  if (entity === 'DataBreach') return 'Data breach recorded. Open the authorised register to review.';
  return message;
}
export async function notifyRoutedManagement(service, entity, recordId, type, message, tenantId) {
  if (!ROLES[entity] || exactTenant({tenant_id:tenantId}) !== tenantId || !tenantId) return 0;
  const records = await service.entities.User.list();
  const recipients = (Array.isArray(records) ? records : records?.items || []).filter((user) =>
    typeof user?.id === 'string' && user.id && exactTenant(user) === tenantId &&
    ROLES[entity].includes(user.role) && user.account_status === 'Active' && user.access_approved === true &&
    (user.platform_access_scope || user.data?.platform_access_scope) !== 'metadata_owner');
  const safeMessage = routedAlertMessage(entity, message);
  let sent = 0;
  for (let offset = 0; offset < recipients.length; offset += 6) {
    await Promise.all(recipients.slice(offset, offset + 6).map(async (user) => {
      const key = { recipient_id: user.id, linked_entity_type: entity, linked_entity_id: recordId, type, tenant_id: tenantId };
      const existing = await service.entities.Notification.filter(key, { limit: 1 });
      const items = Array.isArray(existing) ? existing : existing?.items;
      if (!Array.isArray(items)) throw new Error('Unable to confirm existing routed notification.');
      if (items.length) return;
      await service.entities.Notification.create({ ...key, message: safeMessage, recipient: user.full_name || user.email, read: false, action_url: entity === 'Incident' ? `/incidents/${encodeURIComponent(recordId)}` : (PATHS[entity] || '/') });
      sent++;
    }));
  }
  return sent;
}

import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

const RECIPIENT_ROLES = ['Team Leader', 'Administration'];
const ROLES = ['admin', 'Provider Administrator', ...RECIPIENT_ROLES];
const allowed = (user) => user?.id && ROLES.includes(user.role)
  && user.account_status === 'Active' && user.access_approved === true;
const tenantOf = (user) => user?.tenant_id || user?.data?.tenant_id;
const itemsOf = (page) => Array.isArray(page) ? page : page?.items || [];
const response = (body, status = 200) => Response.json(body, { status });
const visibleFields = ({ id, handover_date, body, sender_id, sender_name, recipient_id, recipient_name, acknowledged_at }) =>
  ({ id, handover_date, body, sender_id, sender_name, recipient_id, recipient_name, acknowledged_at });

export default perBusiness(async function (req) {
  try {
    const body = await req.json();
    const base44 = createScopedClientFromRequest(req);
    const actor = await base44.auth.me();
    if (!allowed(actor) || !tenantOf(actor) || body?.tenant_id !== tenantOf(actor)) {
      return response({ error: 'Access denied.' }, 403);
    }
    const entities = base44.asServiceRole.entities;
    const handovers = entities.TeamLeaderHandover;
    if (body.action === 'acknowledge') {
      if (typeof body.id !== 'string' || !body.id || body.id.length > 120) return response({ error: 'Invalid handover.' }, 400);
      const record = await handovers.get(body.id);
      if (!record || record.recipient_id !== actor.id) return response({ error: 'Handover not found.' }, 404);
      if (record.acknowledged_at) return response({ item: visibleFields(record) });
      const acknowledged_at = new Date().toISOString();
      await handovers.update(record.id, { acknowledged_at });
      return response({ item: visibleFields({ ...record, acknowledged_at }) });
    }
    if (typeof body.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.day)) {
      return response({ error: 'Select a handover date.' }, 400);
    }
    if (body.action === 'list') {
      const options = { sort: '-created_date', limit: 100 };
      const [sent, received, directory] = await Promise.all([
        handovers.filter({ handover_date: body.day, sender_id: actor.id }, options),
        handovers.filter({ handover_date: body.day, recipient_id: actor.id }, options),
        entities.User.filter({ role: { $in: RECIPIENT_ROLES }, account_status: 'Active', access_approved: true }, { limit: 100, fields: ['full_name', 'role', 'tenant_id', 'account_status', 'access_approved'] }),
      ]);
      const items = [...itemsOf(sent), ...itemsOf(received)].map(visibleFields);
      const recipients = itemsOf(directory).filter(u => allowed(u) && RECIPIENT_ROLES.includes(u.role) && tenantOf(u) === tenantOf(actor) && u.id !== actor.id)
        .map(u => ({ id: u.id, name: u.full_name || u.role, role: u.role }));
      return response({ items, recipients, actorId: actor.id });
    }
    if (body.action === 'send') {
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      if (!note || note.length > 3000 || typeof body.recipientId !== 'string' || !body.recipientId || body.recipientId.length > 120) {
        return response({ error: 'Enter a note and choose a recipient.' }, 400);
      }
      const recipient = await entities.User.get(body.recipientId);
      if (!allowed(recipient) || !RECIPIENT_ROLES.includes(recipient.role) || tenantOf(recipient) !== tenantOf(actor) || recipient.id === actor.id) {
        return response({ error: 'Choose an active team leader or administration colleague from your organisation.' }, 400);
      }
      const record = await handovers.create({
        handover_date: body.day, body: note, sender_id: actor.id, sender_name: actor.full_name || '',
        recipient_id: recipient.id, recipient_name: recipient.full_name || '',
      });
      return response({ item: visibleFields(record) }, 201);
    }
    return response({ error: 'Unknown action.' }, 400);
  } catch {
    return response({ error: 'Unable to complete the handover request.' }, 500);
  }
});

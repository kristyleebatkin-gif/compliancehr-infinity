import { approvedRecipients } from './inAppReminderSweep.ts';
import { auDate, dateValid, normalizeEmail } from './personalReminders.ts';
import { readWorkflowRecords } from './workflowSafety.ts';

export const HANDOVER_ROLES = ['Team Leader', 'Administration', 'Management', 'Provider Administrator', 'admin'];
const tenantOf = (record) => record?.tenant_id || record?.data?.tenant_id;
const validId = (value) => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 120;
const response = (body, status = 200) => ({ body, status });

// Unambiguous, current business membership and a verified registered account.
// Optional membership email must agree with the authenticated account if populated.
export function approvedHandoverAccounts(accounts, members, tenant, today) {
  return approvedRecipients(accounts, members, tenant, today).filter(account => {
    if (!validId(account.id) || !HANDOVER_ROLES.includes(account.role)) return false;
    const active = members.filter(m => m.tenant_id === tenant && m.user_id === account.id && m.status === 'Active'
      && (!m.starts_on || dateValid(m.starts_on) && m.starts_on <= today)
      && (!m.ends_on || dateValid(m.ends_on) && m.ends_on >= today));
    return active.length === 1 && (!active[0].user_email || normalizeEmail(active[0].user_email) === normalizeEmail(account.email));
  });
}
export function verifiedHandoverActor(actor, approved, tenant) {
  return actor?.id && tenantOf(actor) === tenant && actor.account_status === 'Active'
    && actor.access_approved === true && approved.some(a => a.id === actor.id && a.role === actor.role && normalizeEmail(a.email) === normalizeEmail(actor.email));
}

export function handoverAcknowledgement(record, now) {
  const value = record?.acknowledged_at;
  if (value === undefined || value === null || value === '') return 'awaiting';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    || !dateValid(value.slice(0,10))) return 'review';
  const n = Date.parse(value);
  return Number.isFinite(n) && n <= now ? 'recorded' : 'review';
}
const validRecord = (r, tenant) => validId(r?.id) && tenantOf(r) === tenant && validId(r.sender_id) && validId(r.recipient_id)
  && dateValid(r.handover_date) && typeof r.body === 'string';
export function handoverVisible(record, now) {
  const { id, handover_date, body, sender_id, sender_name, recipient_id, recipient_name, acknowledged_at } = record;
  const acknowledgement_state = handoverAcknowledgement(record, now);
  return { id, handover_date, body, sender_id, sender_name, recipient_id, recipient_name,
    acknowledged_at: acknowledgement_state === 'recorded' ? acknowledged_at : null, acknowledgement_state };
}
const recordForRecipient = (record, tenant, actorId) => validRecord(record, tenant) && record.recipient_id === actorId;

export async function readHandoverOutstanding(dao, tenant, actorId, today, now) {
  const rows = await readWorkflowRecords(dao, { tenant_id: tenant, recipient_id: actorId, handover_date: { $lte: today } }, { sort: 'id' });
  if (rows.some(r => !recordForRecipient(r, tenant, actorId) || r.handover_date > today)) {
    throw new Error('Handover recipient/date scope not verified.');
  }
  return rows.filter(r => handoverAcknowledgement(r, now) !== 'recorded');
}

export function handoverReminder(record, role, now) {
  return {
    id: 'handover:' + record.id, title: handoverAcknowledgement(record, now) === 'review' ? 'Handover acknowledgement needs review' : 'Handover awaiting acknowledgement',
    message: 'Handover dated ' + record.handover_date + '. Open your handover workspace to review.',
    href: role === 'Team Leader' ? '/team-leader' : role === 'Administration' ? '/today' : '/dashboard',
    priority: 'Warning',
  };
}

const missing = (error) => error?.status === 404 || error?.response?.status === 404;
const get = (dao, id) => dao.get(id).catch(error => { if (missing(error)) return null; throw error; });

async function confirmedWrite(dao, result, match) {
  // An echoed payload is not independent evidence of persistence. A partial
  // receipt may identify the record, but only an exact readback confirms it.
  if (!validId(result?.id)) return null;
  const loaded = await get(dao, result.id);
  return loaded?.id === result.id && match(loaded) ? loaded : null;
}

// Testable server command. The caller's business is set by perBusiness; no caller-supplied
// recipient attributes, acknowledgements, profile names or tenant scope are trusted.
export async function teamHandoverCommand(base, actor, body, now = Date.now()) {
  const tenant = base.businessId;
  if (!tenant || !actor?.id || actor.account_status !== 'Active' || actor.access_approved !== true
    || !HANDOVER_ROLES.includes(actor.role) || tenantOf(actor) !== tenant || body?.tenant_id !== tenant) {
    return response({ error: 'Approved handover access and business identity required.' }, 403);
  }
  if (!['list','send','acknowledge'].includes(body.action)) return response({ error: 'Unknown action.' }, 400);
  if (body.action !== 'acknowledge' && !dateValid(body.day)) return response({ error: 'Select a valid handover date.' }, 400);
  if (body.action === 'acknowledge' && !validId(body.id)) return response({ error: 'Invalid handover.' }, 400);
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (body.action === 'send' && (!note || note.length > 3000 || !validId(body.recipientId))) {
    return response({ error: 'Enter a note and choose a recipient.' }, 400);
  }
  const entities = base.asServiceRole.entities;
  const today = auDate(now);
  const scan = async(name, query = {}) => {
    const records = await readWorkflowRecords(entities[name], { ...query, tenant_id: tenant }, { sort: 'id' });
    if (records.some(r => tenantOf(r) !== tenant)) throw new Error('Business scope not verified.');
    return records;
  };
  const [accounts,members] = await Promise.all([scan('User'),scan('TenantMembership',{status:'Active'})]);
  const approved = approvedHandoverAccounts(accounts,members,tenant,today);
  if (!verifiedHandoverActor(actor,approved,tenant)) return response({ error: 'Unambiguous active business membership required.' }, 403);
  const dao = entities.TeamLeaderHandover;

  if (body.action === 'list') {
    const [sent,received,outstanding] = await Promise.all([
      scan('TeamLeaderHandover',{handover_date:body.day,sender_id:actor.id}),
      scan('TeamLeaderHandover',{handover_date:body.day,recipient_id:actor.id}),
      readHandoverOutstanding(dao,tenant,actor.id,today,now),
    ]);
    if (sent.some(r => !validRecord(r,tenant) || r.sender_id !== actor.id || r.handover_date !== body.day)
      || received.some(r => !recordForRecipient(r,tenant,actor.id) || r.handover_date !== body.day)) {
      throw new Error('Handover listing scope not verified.');
    }
    const items = [...new Map([...sent,...received].map(r => [r.id,r])).values()].map(r => handoverVisible(r,now));
    const earlier = outstanding.filter(r => r.handover_date !== body.day).map(r => handoverVisible(r,now));
    const recipients = approved.filter(u => u.id !== actor.id).map(u => ({id:u.id,name:u.full_name || u.role,role:u.role}));
    return response({ok:true,items,outstanding:earlier,recipients,actorId:actor.id});
  }
  if (body.action === 'send') {
    const recipient = approved.find(u => u.id === body.recipientId && u.id !== actor.id);
    if (!recipient) return response({error:'Choose an active approved recipient with verified membership in this business.'},400);
    const payload = {handover_date:body.day,body:note,sender_id:actor.id,sender_name:actor.full_name || '',
      recipient_id:recipient.id,recipient_name:recipient.full_name || ''};
    const saved = await dao.create(payload);
    const confirmed = await confirmedWrite(dao,saved,r => validRecord(r,tenant) && r.sender_id===actor.id
      && r.recipient_id===recipient.id && r.handover_date===body.day && r.body===note && handoverAcknowledgement(r,now)==='awaiting');
    if (!confirmed) return response({error:'Handover write could not be confirmed; refresh before retrying.'},502);
    return response({ok:true,outcome:'recorded_for_recipient',item:handoverVisible(confirmed,now)},201);
  }

  const record = await get(dao,body.id);
  if (!recordForRecipient(record,tenant,actor.id)) return response({error:'Handover not found.'},404);
  const prior = handoverAcknowledgement(record,now);
  if (prior === 'review') return response({error:'Existing acknowledgement timestamp requires review; it has not been overwritten.'},409);
  if (prior === 'recorded') return response({ok:true,outcome:'acknowledgement_recorded',item:handoverVisible(record,now)});
  const acknowledged_at = new Date(now).toISOString();
  const saved = await dao.update(record.id,{acknowledged_at});
  const confirmed = await confirmedWrite(dao,saved,r => recordForRecipient(r,tenant,actor.id) && r.id===record.id
    && r.sender_id===record.sender_id && r.handover_date===record.handover_date && r.body===record.body
    && handoverAcknowledgement(r,now)==='recorded' && Date.parse(r.acknowledged_at)===now);
  if (!confirmed) return response({error:'Acknowledgement write could not be confirmed; refresh before retrying.'},502);
  return response({ok:true,outcome:'acknowledgement_recorded',item:handoverVisible(confirmed,now)});
}

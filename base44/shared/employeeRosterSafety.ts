// STAGED canonical personal roster contract. Not imported by the existing
// employeeRoster entry point until linked-ID reconciliation and a coordinated
// hosted backend/client release have been approved. No legacy name fallback.
import { hasApprovedAccess, normalizeRole } from './roleMatrix.ts';
import { screeningProblem } from './workerScreeningContract.ts';
import { auDate, dateValid } from './personalReminders.ts';

export const EMPLOYEE_ROSTER_CONTRACT = 'canonical-roster-v1';
const PAGE_SIZE = 25;
const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v) && v !== '__unlinked__';
const exactTenant = (r: any, tenantId: string) => r?.tenant_id === tenantId;
const present = (v: unknown) => v !== null && v !== undefined && v !== '';
const isoInstant = (v: unknown): number | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v) || !dateValid(v.slice(0, 10))) return null;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};
class RosterRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const refuse = (status: number, message: string): never => { throw new RosterRequestError(status, message); };
const denied = () => refuse(403, 'Your approved account and linked assignment could not be verified. Contact your roster coordinator.');
const uncertain = () => refuse(409, 'The roster change was not confirmed. Refresh and contact your coordinator before retrying. Keep a record of your actual work and clock times.');
const unknownRead = () => refuse(503, 'The roster evidence could not be fully checked. Refresh or contact your coordinator.');
const FIELDS = ['id','tenant_id','staff_profile_id','participant_id','employee_name','participant_name','date','start_time','end_time','status','staff_confirmation','location','notes','service_type','clock_in','clock_out','approval_status'];
const PERSON_FIELDS = ['id','tenant_id','full_name','status','admin_approved'];

function pageItems(page: any, limit: number, cursor?: string) {
  if (!Array.isArray(page?.items) || page.items.length > limit || (page.has_more !== undefined && typeof page.has_more !== 'boolean')) return unknownRead();
  if (page.has_more === true && (!page.next_cursor || typeof page.next_cursor !== 'string' || page.next_cursor.length > 4000 || page.next_cursor === cursor || page.items.length === 0)) return unknownRead();
  if (page.next_cursor && page.has_more !== true) return unknownRead();
  if (page.items.length === limit && page.has_more !== false && !page.next_cursor) return unknownRead();
  const ids = new Set<string>();
  for (const row of page.items) {
    if (!validId(row?.id) || ids.has(row.id)) return unknownRead();
    ids.add(row.id);
  }
  return page.items;
}
async function unique(dao: any, query: any, fields: string[]) {
  const page = await dao.filter(query, { limit: 2, fields });
  const rows = pageItems(page, 2);
  if (rows.length !== 1 || page.has_more === true || page.next_cursor) return denied();
  return rows[0];
}
const findOrNull = (dao: any, id: string) => dao.get(id).catch((error: any) => {
  if (error?.status === 404 || error?.response?.status === 404) return null;
  throw error;
});
const contextValue = (u: any, field: string) => {
  const a = u?.[field], b = u?.data?.[field];
  if (present(a) && present(b) && a !== b) return denied();
  return a || b;
};

async function authorisedContext(base: any, body: any, now: number) {
  if (!await base.auth.isAuthenticated()) return refuse(401, 'Sign in required.');
  const user = await base.auth.me();
  if (!user?.id || user.role !== 'Employee' || user.account_status !== 'Active' || user.access_approved !== true ||
      !hasApprovedAccess(user) || typeof user.email !== 'string' || !user.email.trim()) return denied();
  const tenant = base.businessId;
  const linkedId = contextValue(user, 'personal_staff_profile_id');
  if (!validId(tenant) || body?.tenant_id !== tenant || contextValue(user, 'tenant_id') !== tenant || !validId(linkedId)) return denied();
  const e = base.asServiceRole.entities;
  const today = auDate(now);
  const [business, membership, staff] = await Promise.all([
    unique(e.Tenant, { tenant_key: tenant }, ['id','tenant_key','status']),
    unique(e.TenantMembership, { tenant_id: tenant, user_id: user.id, status:'Active' },
      ['id','tenant_id','user_id','user_email','status','membership_role','starts_on','ends_on']),
    unique(e.StaffProfile, { tenant_id: tenant, email: user.email },
      ['id','tenant_id','email','full_name','status']),
  ]);
  if (business.tenant_key !== tenant || business.status !== 'Active' || !exactTenant(membership, tenant) ||
      membership.user_id !== user.id || membership.status !== 'Active' ||
      normalizeRole(membership.membership_role) !== 'Employee' ||
      (present(membership.user_email) && membership.user_email !== user.email) ||
      (present(membership.starts_on) && (!dateValid(membership.starts_on) || membership.starts_on > today)) ||
      (present(membership.ends_on) && (!dateValid(membership.ends_on) || membership.ends_on < today)) ||
      !exactTenant(staff, tenant) || staff.id !== linkedId || staff.email !== user.email ||
      typeof staff.full_name !== 'string' || !staff.full_name.trim() || !['Active','On Leave','Inactive'].includes(staff.status)) return denied();
  return { e, tenant, staff };
}

function ownShift(shift: any, staff: any, tenant: string) {
  return Boolean(validId(shift?.id) && exactTenant(shift, tenant) &&
    shift.staff_profile_id === staff.id && shift.employee_name === staff.full_name && validId(shift.participant_id) && dateValid(shift.date) &&
    typeof shift.participant_name === 'string' && shift.participant_name.trim());
}
function participantMatches(shift: any, person: any, tenant: string) {
  return Boolean(person && exactTenant(person, tenant) && person.id === shift.participant_id &&
    typeof person.full_name === 'string' && person.full_name.trim() && person.full_name === shift.participant_name);
}
const isApprovedParticipant = (person: any) => person?.admin_approved === true && person?.status === 'Active';
function canFinish(shift: any, now: number) {
  const start = isoInstant(shift.clock_in);
  return shift.status === 'In Progress' && start !== null && start <= now && !present(shift.clock_out);
}
// Candidate runtime: a complete tenant/person-scoped evidence read. Unavailable
// evidence grants no new attendance/confirmation action; valid clock-out remains possible.
async function screeningContext(e: any, tenant: string, staff: any, now: number) {
  try {
    const page = await e.WorkforceAssuranceRecord.filter({tenant_id:tenant,staff_id:staff.id,record_type:'Screening Verification',screening_type:'NDIS Worker Screening'}, {
      limit:100, fields:['id','tenant_id','staff_id','staff_name','record_type','screening_type','record_date','verification_date','verification_source','verification_reference','reviewer','expiry_date','status'],
    });
    const rows = pageItems(page,100);
    if (page.has_more || page.next_cursor || rows.some((row: any) => row.tenant_id !== tenant || row.staff_id !== staff.id ||
      row.record_type !== 'Screening Verification' || row.screening_type !== 'NDIS Worker Screening')) return null;
    return {tenantId:tenant,today:auDate(now),staffProfiles:[staff],screening:rows};
  } catch {return null;}
}
function permissions(shift: any, staff: any, person: any, now: number, screening: any) {
  // Never block valid clock-out because screening/competence/approval is unknown
  // or because the linked participant was deactivated during an ongoing shift.
  // This is attendance evidence only, not authorisation of care or pay approval.
  if (canFinish(shift, now)) return ['finish'];
  if (staff.status !== 'Active' || !isApprovedParticipant(person) || shift.status !== 'Scheduled' ||
      present(shift.clock_in) || present(shift.clock_out) || shift.staff_confirmation === 'Declined' ||
      !screening || screeningProblem(shift,screening)) return [];
  return shift.staff_confirmation === 'Confirmed' ? ['start'] : ['confirm','start'];
}
function safeShift(shift: any, staff: any, person: any, now: number, screening: any) {
  const allowed = permissions(shift, staff, person, now, screening);
  const restricted = !isApprovedParticipant(person) || staff.status === 'Inactive';
  if (restricted && !allowed.includes('finish')) return null;
  // Redact participant metadata if only historical clock-out access is retained.
  const keys = restricted ? ['id','date','start_time','end_time','status','staff_confirmation','clock_in','clock_out','approval_status'] :
    ['id','participant_id','participant_name','date','start_time','end_time','status','staff_confirmation','location','notes','service_type','clock_in','clock_out','approval_status'];
  return { ...Object.fromEntries(keys.filter(key => shift[key] !== undefined).map(key => [key, shift[key]])),
    action_permissions: allowed, attendance_only: restricted };
}

async function listShifts(e: any, tenant: string, staff: any, body: any, now: number) {
  const { from, to, participant_id, cursor } = body;
  if (!dateValid(from) || !dateValid(to) || to < from || Date.parse(to) - Date.parse(from) > 366*86400000 ||
      (present(participant_id) && !validId(participant_id)) ||
      (present(cursor) && (typeof cursor !== 'string' || cursor.length > 4000))) return refuse(400, 'Choose dates within a valid range of one year.');
  const query = { tenant_id: tenant, staff_profile_id: staff.id, date: { $gte: from, $lte: to },
    ...(present(participant_id) ? { participant_id } : {}) };
  const page = await e.Shift.filter(query, { sort: 'date', limit: PAGE_SIZE, fields: FIELDS, ...(cursor ? { cursor } : {}) });
  const supplied = pageItems(page, PAGE_SIZE, cursor);
  const candidates = supplied.filter((s: any) => ownShift(s, staff, tenant) && dateValid(s.date) && s.date >= from && s.date <= to &&
    (!present(participant_id) || s.participant_id === participant_id));
  const ids = [...new Set<string>(candidates.map((s: any) => s.participant_id))];
  const personPage = ids.length ? await e.ParticipantProfile.filter(
    { tenant_id: tenant, id: { $in: ids } }, { limit: PAGE_SIZE+1, fields: PERSON_FIELDS }) : { items: [], has_more: false };
  const persons = pageItems(personPage, PAGE_SIZE+1);
  // All requested IDs fit on one page; a continued result is not complete proof.
  if (personPage.has_more === true || personPage.next_cursor ||
      persons.some((person: any) => !exactTenant(person, tenant) || !ids.includes(person.id))) return unknownRead();
  const screening = await screeningContext(e,tenant,staff,now);
  const items = [];
  for (const shift of candidates) {
    const person = persons.find(p => p.id === shift.participant_id);
    if (!participantMatches(shift, person, tenant)) continue;
    const row = safeShift(shift, staff, person, now, screening);
    if (row) items.push(row);
  }
  return { items, has_more: page.has_more === true, next_cursor: page.has_more === true ? page.next_cursor : null,
    review_required: items.length !== supplied.length };
}

async function recordAttendance(e: any, tenant: string, staff: any, body: any, now: number) {
  if (!validId(body.shift_id)) return refuse(400, 'Select a linked shift.');
  const shift = await findOrNull(e.Shift, body.shift_id);
  if (!ownShift(shift, staff, tenant) || shift.id !== body.shift_id) return denied();
  const person = await findOrNull(e.ParticipantProfile, shift.participant_id);
  if (!participantMatches(shift, person, tenant)) return denied();
  const screening = body.action === 'finish' ? null : await screeningContext(e,tenant,staff,now);
  if (body.action === 'confirm' && shift.status === 'Scheduled' && shift.staff_confirmation === 'Confirmed' &&
      staff.status === 'Active' && isApprovedParticipant(person) && screening && !screeningProblem(shift,screening) && !present(shift.clock_in) && !present(shift.clock_out)) {
    return { success:true, shift_id:shift.id, already_recorded:true };
  }
  if (!permissions(shift, staff, person, now, screening).includes(body.action)) return refuse(409, 'This action is not available for the shift. Record actual work details and contact your coordinator if correction is required.');
  // A changed record must not be overwritten by an older clock action. Verify
  // both conditional update response and re-read; no automatic retry.
  if (isoInstant(shift.updated_date) === null) return uncertain();
  const at = new Date(now).toISOString();
  const changes = body.action === 'confirm' ? { staff_confirmation:'Confirmed' } :
    body.action === 'start' ? { status:'In Progress', clock_in:at } :
      { status:'Completed', clock_out:at, approval_status:'Pending Approval' };
  const query = { id:shift.id, tenant_id:tenant, staff_profile_id:staff.id, employee_name:staff.full_name, participant_id:shift.participant_id,
    participant_name:shift.participant_name, status:shift.status, updated_date:shift.updated_date,
    ...(present(shift.clock_in) ? { clock_in:shift.clock_in } : { clock_in: { $in:[null,''] } }),
    clock_out:{ $in:[null,''] } };
  const receipt = await e.Shift.updateMany(query, { $set: changes });
  if (receipt?.success !== true || receipt.updated !== 1 || receipt.has_more === true) return uncertain();
  const actual = await findOrNull(e.Shift, shift.id);
  if (!ownShift(actual, staff, tenant) || !participantMatches(actual, person, tenant) || actual.id !== shift.id ||
      Object.entries(changes).some(([k,v]) => k.startsWith('clock_') ? isoInstant(actual[k]) !== isoInstant(v) : actual[k] !== v) ||
      (body.action === 'finish' && isoInstant(actual.clock_in) !== isoInstant(shift.clock_in))) return uncertain();
  return { success:true, shift_id:actual.id, action:body.action, status:actual.status,
    ...(body.action === 'start' ? {clock_in:actual.clock_in} : body.action === 'finish' ? {clock_out:actual.clock_out,approval_status:actual.approval_status} : {staff_confirmation:actual.staff_confirmation}) };
}

export async function canonicalEmployeeRosterAction(base: any, body: any, now = Date.now()) {
  if (body?.contract !== EMPLOYEE_ROSTER_CONTRACT || !['list','confirm','start','finish'].includes(body?.action)) return refuse(400, 'Unsupported roster request.');
  const { e, tenant, staff } = await authorisedContext(base, body, now);
  const result = body.action === 'list' ? await listShifts(e,tenant,staff,body,now) :
    await recordAttendance(e,tenant,staff,body,now);
  return { contract:EMPLOYEE_ROSTER_CONTRACT, scope:{ tenant_id:tenant, staff_profile_id:staff.id }, ...result };
}

// Planned entry-point adapter: call with the existing perBusiness-scoped client.
// Do not activate this adapter against legacy data until the release gate passes.
export async function canonicalEmployeeRosterResponse(base: any, req: Request) {
  try {
    const text = await req.text();
    if (text.length > 16000) return Response.json({error:'Request too large.'}, {status:400});
    const body = JSON.parse(text);
    return Response.json(await canonicalEmployeeRosterAction(base,body));
  } catch (error) {
    if (error instanceof RosterRequestError) return Response.json({error:error.message}, {status:error.status});
    if (error instanceof SyntaxError) return Response.json({error:'Invalid request.'}, {status:400});
    return Response.json({error:'Roster request could not be confirmed. Contact your coordinator and record actual attendance if needed.'}, {status:503});
  }
}

import { hasApprovedAccess } from './appAccess.ts';
export const LEAVE_REVIEWERS = ['admin', 'Provider Administrator', 'Human Resources Manager'];
const PLANNERS = [...LEAVE_REVIEWERS, 'Administration', 'Team Leader', 'Rostering Coordinator'];
const STAFF = [...PLANNERS, 'Employee', 'Support Worker', 'Management', 'Compliance Manager'];
const LEAVE_TYPES = ['Annual', 'Personal / Sick', "Carer's", 'Unpaid', 'Long Service', 'Study', 'Family & Domestic Violence', 'Compassionate / Bereavement', 'Community Service', 'Parental', 'Other'];
const validDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const validTime = (v: unknown): v is string => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const safeText = (v: unknown, max = 1000) => typeof v === 'string' && v.length <= max ? v.trim() : '';
const hasMore = (p: any) => !!(p?.has_more || p?.next_cursor);
const unique = (p: any) => {
  if (!Array.isArray(p?.items) || p.items.length !== 1 || hasMore(p) || !p.items[0]?.id) throw new Error('One unique employee profile is required. Ask HR to link your account or resolve duplicate names.');
  return p.items[0];
};
export function calendarDays(start: unknown, end: unknown) {
  if (!validDate(start) || !validDate(end) || end < start) throw new Error('Enter valid dates with the end date on or after the start.');
  return (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
}
export function availabilityPayload(data: any) {
  if (!['Available', 'Unavailable'].includes(data?.type) || !validDate(data?.date) || typeof data.all_day !== 'boolean') throw new Error('Choose a valid date and availability type.');
  if (!data.all_day && (!validTime(data.start_time) || !validTime(data.end_time) || data.start_time >= data.end_time)) throw new Error('Enter a start and later end time on the same day, or select All day. Split overnight entries across dates.');
  return { type: data.type, date: data.date, all_day: data.all_day, ...(data.all_day ? {} : { start_time: data.start_time, end_time: data.end_time }), notes: safeText(data.notes) };
}
function brisbaneDate(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year', 'month', 'day'].map(k => p.find(x => x.type === k)?.value).join('-');
}
async function ownProfile(entities: any, user: any) {
  const linked = await entities.StaffProfile.filter({ linked_user_id: user.id }, { limit: 2 });
  if (!Array.isArray(linked?.items) || hasMore(linked) || linked.items.length > 1) throw new Error('Ambiguous employee profile link.');
  if (linked.items.length === 1) return unique(linked);
  if (!user.email) throw new Error('Link your employee profile first.');
  const staff = unique(await entities.StaffProfile.filter({ email: user.email }, { limit: 2 }));
  if (staff.linked_user_id && staff.linked_user_id !== user.id) throw new Error('Employee profile belongs to a different login.');
  return staff;
}
async function selectedProfile(entities: any, user: any, body: any, planner: boolean) {
  if (!planner || (!body.staff_profile_id && !body.staff_name)) {
    const own = await ownProfile(entities, user);
    if ((body.staff_profile_id && body.staff_profile_id !== own.id) || (body.staff_name && body.staff_name !== own.full_name)) throw new Error('Only your linked employee record can be used.');
    return own;
  }
  if (body.staff_profile_id) {
    const staff = await entities.StaffProfile.get(body.staff_profile_id);
    if (!staff?.id) throw new Error('Employee profile not found in this business.');
    return staff;
  }
  return unique(await entities.StaffProfile.filter({ full_name: body.staff_name }, { limit: 2 }));
}
const confirmed = (record: any, expected: any) => {
  if (!record?.id || Object.entries(expected).some(([key, value]) => record[key] !== value)) throw new Error('Record change not confirmed. Reload the register before retrying.');
  return record;
};
const redactLeave = (r: any, full: boolean) => {
  if (full) return r;
  const { reason: _r, notes: _n, leave_type: _t, ...rest } = r;
  return { ...rest, leave_type: 'Leave' };
};
export async function workforceAction(entities: any, user: any, body: any) {
  if (!user?.id || user.account_status !== 'Active' || user.access_approved !== true || !hasApprovedAccess(user) || !STAFF.includes(user.role)) throw new Error('Approved staff access required.');
  const planner = PLANNERS.includes(user.role);
  const reviewer = LEAVE_REVIEWERS.includes(user.role);
  const action = body?.action;
  const data = body?.data || {};
  if (['listLeave', 'listAvailability'].includes(action)) {
    const mine = !planner || body.personal === true || !!body.staff_profile_id || !!body.staff_name;
    const staff = mine ? await selectedProfile(entities, user, body, planner && !body.personal) : null;
    const query = staff ? { staff_profile_id: staff.id } : {};
    const dao = action === 'listLeave' ? entities.LeaveRequest : entities.StaffAvailability;
    if (action === 'listAvailability') Object.assign(query, { archived: { $ne: true } });
    const items = [], seen = new Set<string>(), cursors = new Set<string>();
    let cursor: string | undefined;
    for (let i = 0; i < 20; i++) {
      const page = await dao.filter(query, { sort: action === 'listLeave' ? '-start_date' : '-date', limit: 100, ...(cursor ? { cursor } : {}) });
      if (!Array.isArray(page?.items)) throw new Error('Register unavailable.');
      for (const row of page.items) {
        if (!row?.id || seen.has(row.id)) throw new Error('Duplicate or malformed register row.');
        seen.add(row.id);
        items.push(action === 'listLeave' ? redactLeave(row, reviewer || (staff && (!planner || body.personal === true))) : row);
      }
      if (!hasMore(page)) return { items, staff: staff ? { id: staff.id, full_name: staff.full_name } : null };
      cursor = page.next_cursor;
      if (!cursor || cursors.has(cursor)) throw new Error('Register pagination not confirmed.');
      cursors.add(cursor);
    }
    throw new Error('Register limit reached; narrow the scope.');
  }
  if (action === 'createLeave' || action === 'createAvailability') {
    const staff = await selectedProfile(entities, user, body, planner);
    if (!staff.full_name || ['Inactive', 'Terminated', 'Archived'].includes(staff.status)) throw new Error('Select an active employee profile.');
    if (action === 'createLeave') {
      if (!LEAVE_TYPES.includes(data.leave_type)) throw new Error('Select a valid leave type.');
      const days = calendarDays(data.start_date, data.end_date);
      const payload = { staff_profile_id: staff.id, staff_name: staff.full_name, requester_user_id: user.id, leave_type: data.leave_type, start_date: data.start_date, end_date: data.end_date, days, reason: safeText(data.reason), coverage_arranged: planner ? safeText(data.coverage_arranged) : '', status: 'Pending' };
      const record = confirmed(await entities.LeaveRequest.create(payload), { staff_profile_id: staff.id, status: 'Pending' });
      return { record: redactLeave(record, reviewer || !planner) };
    }
    const payload = { ...availabilityPayload(data), staff_profile_id: staff.id, staff_name: staff.full_name, recorded_by_user_id: user.id, archived: false };
    return { record: confirmed(await entities.StaffAvailability.create(payload), { staff_profile_id: staff.id, date: payload.date, type: payload.type }) };
  }
  if (action === 'decideLeave') {
    if (!reviewer || !['Approved', 'Declined'].includes(data.status)) throw new Error('Authorised HR reviewer required.');
    const prior = await entities.LeaveRequest.get(body.id);
    if (!prior || prior.status !== 'Pending' || !prior.staff_profile_id) throw new Error('Only a pending request linked to an employee can be decided.');
    calendarDays(prior.start_date, prior.end_date);
    const staff = await entities.StaffProfile.get(prior.staff_profile_id);
    if (!staff || staff.linked_user_id === user.id || (staff.email && staff.email.toLowerCase() === user.email?.toLowerCase()) || prior.requester_user_id === user.id) throw new Error('A different authorised reviewer must decide this request.');
    const payload = { status: data.status, decided_by: user.full_name || user.email || user.id, decided_by_user_id: user.id, decided_date: brisbaneDate() };
    return { record: confirmed(await entities.LeaveRequest.update(prior.id, payload), { status: data.status, decided_by_user_id: user.id }) };
  }
  if (action === 'archiveAvailability') {
    const prior = await entities.StaffAvailability.get(body.id);
    if (!prior || prior.archived || !prior.staff_profile_id) throw new Error('No active linked availability entry found.');
    if (!planner && prior.staff_profile_id !== (await ownProfile(entities, user)).id) throw new Error('Only your own availability can be removed.');
    return { record: confirmed(await entities.StaffAvailability.update(prior.id, { archived: true, archived_by_user_id: user.id }), { archived: true }) };
  }
  throw new Error('Unsupported workforce action.');
}

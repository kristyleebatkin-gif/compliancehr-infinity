// Frontend evidence checks for existing legacy endpoints. These do not replace
// native authorization, prove delivery, authorize migration, or make writes atomic.
export const UNCONFIRMED_WRITE = 'The action may already be recorded, but the write could not be independently confirmed. Your draft is retained where applicable; check existing records before repeating the action.';
export const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value);
const fail = () => { throw new Error(UNCONFIRMED_WRITE); };
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const validStamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  && validDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now();
const sameValue = (actual, expected, normalise) => normalise ? (actual ?? '') === (expected ?? '') : actual === expected;
export function actorScope(user) {
  const top = user?.tenant_id; const nested = user?.data?.tenant_id;
  if (top && nested && top !== nested) return null;
  if (!validId(user?.id) || !validId(top || nested) || !user?.role || user.account_status !== 'Active' || user.access_approved !== true) return null;
  return { id: user.id, tenantId: top || nested, role: user.role };
}
export const sameActor = (a, b) => Boolean(a && b && a.id === b.id && a.tenantId === b.tenantId && a.role === b.role);
export async function requireSameActor(client, scope) {
  if (!scope || !sameActor(scope, actorScope(await client.auth.me()))) fail();
}
export function functionData(response) {
  const data = response?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data) || response?.error || response?.status >= 400 || data.error) fail();
  return data;
}
export function validatePage(page) {
  if (!page || !Array.isArray(page.items) || page.error || typeof page.has_more !== 'boolean' ||
      (page.has_more && (typeof page.next_cursor !== 'string' || !page.next_cursor)) ||
      page.items.some(row => !validId(row?.id)) || new Set(page.items.map(row => row.id)).size !== page.items.length) fail();
  return page;
}
export async function findScopedRecord(readPage, id) {
  if (!validId(id)) fail();
  let cursor = null;
  const visited = new Set();
  for (let i = 0; i < 10; i++) {
    const page = validatePage(await readPage(cursor));
    const match = page.items.find(row => row.id === id);
    if (match) return match;
    if (!page.has_more || visited.has(page.next_cursor)) fail();
    visited.add(page.next_cursor); cursor = page.next_cursor;
  }
  return fail();
}
export function assertExactRecord(record, expected, optional = []) {
  if (!record || !validId(record.id) || Object.entries(expected).some(([key, value]) => !sameValue(record[key], value, optional.includes(key)))) fail();
  return record;
}
export async function readEmployeeGoalList(client, scope, participantId, participantName, cursor) {
  if (!scope || !validId(participantId) || !participantName) fail();
  await requireSameActor(client, scope);
  const page = validatePage(functionData(await client.functions.invoke('employeeGoals', { action: 'list', participant_id: participantId, cursor })));
  if (page.items.some(row => row.tenant_id !== scope.tenantId || row.participant_name !== participantName)) fail();
  await requireSameActor(client, scope);
  return page;
}
export async function confirmEmployeeGoalCreate(client, scope, participantId, participantName, draft) {
  if (!validId(participantId) || !participantName || typeof draft.goal !== 'string' || !draft.goal.trim() || !Number.isFinite(Number(draft.progress)) ||
      Number(draft.progress) < 0 || Number(draft.progress) > 100 || !['In Progress', 'Achieved', 'On Hold'].includes(draft.status)) fail();
  await requireSameActor(client, scope);
  const data = functionData(await client.functions.invoke('employeeGoals', { action: 'create', participant_id: participantId, values: draft }));
  if (!validId(data.goal?.id)) fail();
  await requireSameActor(client, scope);
  const saved = await findScopedRecord(cursor => readEmployeeGoalList(client, scope, participantId, participantName, cursor), data.goal.id);
  assertExactRecord(saved, {
    id: data.goal.id, tenant_id: scope.tenantId, participant_name: participantName, goal: draft.goal.trim(),
    category: draft.category || '', support_needed: draft.support_needed || '', target_date: draft.target_date || '',
    progress: draft.status === 'Achieved' ? 100 : Number(draft.progress), status: Number(draft.progress) === 100 ? 'Achieved' : draft.status, admin_approved: false
  }, ['category', 'support_needed', 'target_date']);
  await requireSameActor(client, scope);
  return saved;
}
export async function confirmEmployeeGoalProgress(client, scope, participantId, goal, value) {
  if (!validId(participantId) || !validId(goal?.id) || !goal.participant_name || goal.tenant_id !== scope?.tenantId || !Number.isFinite(value) || value < 0 || value > 100) fail();
  await requireSameActor(client, scope);
  const data = functionData(await client.functions.invoke('employeeGoals', { action: 'progress', participant_id: participantId, goal_id: goal.id, values: { progress: value } }));
  if (data.success !== true) fail();
  await requireSameActor(client, scope);
  const saved = await findScopedRecord(cursor => readEmployeeGoalList(client, scope, participantId, goal.participant_name, cursor), goal.id);
  assertExactRecord(saved, { id: goal.id, tenant_id: scope.tenantId, participant_name: goal.participant_name, goal: goal.goal, progress: value,
    status: value === 100 ? 'Achieved' : goal.status === 'Achieved' ? 'In Progress' : goal.status });
  await requireSameActor(client, scope);
  return saved;
}
const handoverRoles = ['Team Leader', 'Administration', 'Management', 'Provider Administrator', 'admin'];
function validHandover(item, scope, day) {
  return validId(item?.id) && item.handover_date === day && validId(item.sender_id) && validId(item.recipient_id)
    && item.sender_id !== item.recipient_id && (item.sender_id === scope.id || item.recipient_id === scope.id)
    && typeof item.body === 'string' && Boolean(item.body.trim()) && item.body.length <= 3000
    && (item.acknowledged_at == null || item.acknowledged_at === '' || validStamp(item.acknowledged_at));
}
export async function readLegacyHandoverList(client, scope, day) {
  if (!scope || !handoverRoles.includes(scope.role) || !validDate(day)) fail();
  await requireSameActor(client, scope);
  const data = functionData(await client.functions.invoke('teamLeaderHandover', { tenant_id: scope.tenantId, action: 'list', day }));
  if (data.actorId !== scope.id || !Array.isArray(data.items) || !Array.isArray(data.recipients) ||
    data.items.some(item => !validHandover(item, scope, day)) ||
    new Set(data.items.map(item => item.id)).size !== data.items.length ||
    data.recipients.some(r => !validId(r?.id) || r.id === scope.id || !handoverRoles.includes(r.role) || typeof r.name !== 'string') ||
    new Set(data.recipients.map(r => r.id)).size !== data.recipients.length) fail();
  // Legacy endpoint strips tenant from its returned rows and may cap the list.
  // A correct same-actor list containing the exact persisted receipt is evidence
  // of that record only, not completeness, recipient delivery or native RLS.
  await requireSameActor(client, scope);
  return data;
}
// Mounted workspace lock only; no claim of cross-device or durable idempotency.
export function createHandoverWriteGate() {
  let pending=false, uncertain=false;
  return {
    begin(){if(pending||uncertain)return false;pending=true;return true;},
    settle(failed){if(failed)uncertain=true;pending=false;},
    blocked(){return pending||uncertain;},
  };
}
const handoverTuple=item=>({id:item.id,handover_date:item.handover_date,body:item.body,sender_id:item.sender_id,recipient_id:item.recipient_id});
export async function confirmLegacyHandover(client, scope, day, action, fields) {
  if (!scope || !handoverRoles.includes(scope.role) || !validDate(day) || !['send', 'acknowledge'].includes(action)) fail();
  if (action === 'send' && (!validId(fields.recipientId) || fields.recipientId === scope.id || typeof fields.note !== 'string' || !fields.note.trim() || fields.note.trim().length > 3000)) fail();
  if (action === 'acknowledge' && (!validId(fields.id)||!validHandover(fields.expected,scope,day)||fields.expected.id!==fields.id||fields.expected.recipient_id!==scope.id)) fail();
  let expected;
  const before=await readLegacyHandoverList(client,scope,day);
  if(action==='send') {
    if(!before.recipients.some(r=>r.id===fields.recipientId))fail();
  } else {
    expected=handoverTuple(fields.expected);
    const fresh=assertExactRecord(before.items.find(row=>row.id===fields.id),expected);
    // An exact already-acknowledged record is evidence without a second write.
    if(validStamp(fresh.acknowledged_at))return fresh;
  }
  await requireSameActor(client, scope);
  const body = action === 'send' ? { recipientId: fields.recipientId, note: fields.note } : { id: fields.id };
  const response = functionData(await client.functions.invoke('teamLeaderHandover', { tenant_id: scope.tenantId, action, day, ...body }));
  const item = response.item;
  if (!validHandover(item, scope, day)) fail();
  if (action === 'send' && (item.sender_id !== scope.id || item.recipient_id !== fields.recipientId || item.body !== fields.note.trim() || item.acknowledged_at)) fail();
  if (action === 'acknowledge') {
    assertExactRecord(item,expected);
    if(!validStamp(item.acknowledged_at))fail();
  }
  const data = await readLegacyHandoverList(client, scope, day);
  const saved = data.items.find(row => row.id === item.id);
  assertExactRecord(saved, expected||handoverTuple(item));
  if ((saved.acknowledged_at || '') !== (item.acknowledged_at || '')) fail();
  return saved;
}

// F-02 / R2: a resolved legacy communication response is not proof of receipt.
// Read back the exact sent record through the current authorized actor. This
// establishes record persistence only, never recipient inbox or email delivery.
function normalizedRecipients(values, allowDuplicates = false) {
  if (!Array.isArray(values) || !values.length || values.length > 25 ||
      values.some(value => typeof value !== 'string' || !value.trim() || value.length > 320)) fail();
  const normalized = values.map(value => value.trim().toLowerCase());
  const unique = [...new Set(normalized)].sort();
  if (!allowDuplicates && unique.length !== normalized.length) fail();
  return unique;
}
const safeVideoInvite = value => typeof value === 'string' &&
  /^https:\/\/meet\.jit\.si\/chr-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export async function confirmEmployeeMessage(client, scope, draft) {
  const { action, subject, body, recipients, emailCopy, emailMode, replyTo } = draft || {};
  if (!scope || !['message', 'video', 'reply'].includes(action) ||
      typeof subject !== 'string' || !subject.trim() || subject.trim().length > 200 ||
      typeof body !== 'string' || body.trim().length > 10000 || (action !== 'video' && !body.trim()) ||
      typeof emailCopy !== 'boolean' || typeof emailMode !== 'boolean') fail();
  if (action === 'reply' && (!validId(replyTo?.id) || replyTo.tenant_id !== scope.tenantId ||
      typeof replyTo.sender_email !== 'string' || emailCopy)) fail();
  const expectedRecipients = normalizedRecipients(action === 'reply' ? [replyTo.sender_email] : recipients, true);
  const expectedParent = action === 'reply' ? replyTo.id : '';
  const expectedKind = action === 'video' ? 'Video Call' : emailCopy ? 'Email' : 'Message';
  await requireSameActor(client, scope);
  let data;
  try {
    data = functionData(await client.functions.invoke('employeeCommunications', {
      action, ...(action === 'reply' ? { parent_id: expectedParent } : {}),
      values: { subject: subject.trim(), body: body.trim(), recipients: expectedRecipients, email_copy: emailCopy, email_mode: emailMode },
    }));
    if (!validId(data.record?.id) || (action === 'video' && !safeVideoInvite(data.record.body))) fail();
    await requireSameActor(client, scope);
    const saved = await findScopedRecord(async cursor => {
      await requireSameActor(client, scope);
      const page = validatePage(functionData(await client.functions.invoke('employeeCommunications', { action: 'list', view: 'sent', cursor })));
      if (page.items.some(row => row.tenant_id !== scope.tenantId)) fail();
      await requireSameActor(client, scope);
      return page;
    }, data.record.id);
    assertExactRecord(saved, {
      id: data.record.id, tenant_id: scope.tenantId, employee_author_id: scope.id,
      entry_kind: expectedKind, subject: subject.trim(), body: action === 'video' ? data.record.body : body.trim(),
      parent_id: expectedParent,
    }, ['parent_id']);
    if (JSON.stringify(normalizedRecipients(saved.recipient_emails)) !== JSON.stringify(expectedRecipients)) fail();
    await requireSameActor(client, scope);
    // Provider response flags are not recipient delivery receipts.
    const emailRequested = emailCopy && action !== 'reply';
    return {
      record: saved,
      emailRequested,
      emailFailureReported: emailRequested && Array.isArray(data.email?.failed) && data.email.failed.length > 0,
    };
  } catch {
    fail();
  }
}

async function readOwnSentRecord(client, scope, id) {
  const saved = await findScopedRecord(async cursor => {
    await requireSameActor(client, scope);
    const page = validatePage(functionData(await client.functions.invoke('employeeCommunications', { action: 'list', view: 'sent', cursor })));
    if (page.items.some(row => row.tenant_id !== scope.tenantId)) fail();
    await requireSameActor(client, scope);
    return page;
  }, id);
  return assertExactRecord(saved, { id, tenant_id: scope.tenantId, employee_author_id: scope.id });
}
const strings = ['shift_type', 'travel_location', 'incident_report', 'issues_concerns'];
const noteTypes = ['Shift Note', 'Employee Incident', 'Feedback Form', 'Issue or Concern Report', 'Change Request', 'Progress Notes', 'Progress Reports'];
const namePresent = value => typeof value === 'string' && Boolean(value.trim());
function attachmentPairs(attachments) {
  if (!Array.isArray(attachments) || attachments.length > 5 || attachments.some(file =>
    !namePresent(file?.name) || file.name.length > 300 || !namePresent(file?.uri) || file.uri.length > 2000)) fail();
  return attachments.map(({ name, uri }) => ({ name, uri }));
}
export async function confirmEmployeeNote(client, scope, draft) {
  const { participantId, participantName, kind, subject, body, date, details = {}, attachments = [] } = draft || {};
  if (!scope || !['Shift Note', 'Employee Log'].includes(kind) ||
      typeof subject !== 'string' || subject.trim().length > 200 || !namePresent(body) ||
      body.trim().length > 10000 || !validDate(date) ||
      (participantId && (!validId(participantId) || !namePresent(participantName) || kind !== 'Shift Note')) ||
      (details.goal_id && (!participantId || !validId(details.goal_id) || body.trim().length > 8000)) ||
      (details.note_type && !noteTypes.includes(details.note_type)) ||
      (details.medication_supervised && !['Yes', 'No'].includes(details.medication_supervised))) fail();
  if ([...strings, 'log_type'].some(field => details[field] != null &&
      (typeof details[field] !== 'string' || details[field].length > (field === 'issues_concerns' ? 3000 : 500)))) fail();
  const travel = Number(details.travel_km || 0);
  if (!Number.isFinite(travel) || travel < 0 || travel > 100000) fail();
  const expectedAttachments = attachmentPairs(attachments);
  const values = { kind, subject: subject.trim(), body: body.trim(), date, attachments: expectedAttachments,
    ...Object.fromEntries(strings.map(key => [key, details[key] || ''])),
    note_type: details.note_type || '', log_type: details.log_type || '', travel_km: travel,
    medication_supervised: details.medication_supervised || '', goal_id: details.goal_id || '' };
  await requireSameActor(client, scope);
  const data = functionData(await client.functions.invoke('employeeCommunications', { action: 'note', participant_id: participantId || '', values }));
  if (!validId(data.record?.id)) fail();
  const saved = await readOwnSentRecord(client, scope, data.record.id);
  const person = participantId ? participantName : saved.person_name;
  if (!namePresent(person) || !Array.isArray(saved.staff_involved) || saved.staff_involved.length !== 1 ||
      !namePresent(saved.staff_involved[0]) || (!participantId && saved.staff_involved[0] !== person)) fail();
  assertExactRecord(saved, { entry_kind: kind, person_type: participantId ? 'Participant' : 'Employee',
    person_name: person, subject: values.subject || `${values.note_type || kind} - ${person}`, body: values.body,
    entry_date: date, note_type: kind === 'Shift Note' ? values.note_type || kind : kind,
    log_type: kind === 'Employee Log' ? values.log_type || 'General Administration' : '',
    travel_km: travel, medication_supervised: values.medication_supervised,
    ...Object.fromEntries(strings.map(key => [key, values[key]])) }, [...strings, 'log_type', 'medication_supervised']);
  if(!details.goal_id&&((saved.goal!=null&&saved.goal!=='')||saved.goal_note_created===true))fail();
  let actual;
  try { actual = attachmentPairs(JSON.parse(saved.attachments_json)); } catch { fail(); }
  if (JSON.stringify(actual) !== JSON.stringify(expectedAttachments)) fail();
  await requireSameActor(client, scope);
  return { record: saved, goalRequested: Boolean(details.goal_id), warningReported: Array.isArray(data.warnings) && data.warnings.length > 0 };
}
export async function confirmEmployeeTeamMessage(client, scope, draft) {
  const { body, staffId, staffName } = draft || {};
  if (!scope || !namePresent(body) || body.trim().length > 10000 ||
      (staffId && (!validId(staffId) || !namePresent(staffName)))) fail();
  const message = body.trim();
  await requireSameActor(client, scope);
  const data = functionData(await client.functions.invoke('employeeCommunications', { action: 'banter', values: { body: message, ...(staffId ? { staff_id: staffId } : {}) } }));
  if (!validId(data.record?.id)) fail();
  const saved = await readOwnSentRecord(client, scope, data.record.id);
  assertExactRecord(saved, { entry_kind: 'Team Banter', person_type: staffId ? 'Employee' : 'General',
    person_name: staffId ? staffName : '', note_type: staffId ? 'Shoutout' : '',
    subject: staffId ? `Shoutout for ${staffName}` : message.slice(0, 80),
    body: staffId ? `Shoutout to ${staffName}: ${message}` : message }, ['person_name', 'note_type']);
  await requireSameActor(client, scope);
  return saved;
}

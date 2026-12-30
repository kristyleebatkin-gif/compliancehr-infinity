import { validId, validatePage, functionData, UNCONFIRMED_WRITE } from './workflowUiReceipts.js';

// Existing tenant-checked DAO, readback and actor checks are defence in depth,
// not an atomic uniqueness guarantee or proof of native authorization.
const fail = () => { throw new Error(UNCONFIRMED_WRITE); };
const equal = (actual, expected) => {
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((v,i) => equal(actual[i],v));
  return expected === '' ? (actual ?? '') === '' : actual === expected;
};
const matches = (row, values) => Object.entries(values).every(([key,value]) => equal(row?.[key],value));
const validScope = (scope, verifyScope) => validId(scope?.id) && validId(scope?.tenantId) && typeof verifyScope === 'function';

export async function readScopedRecord(dao, id, scope, verifyScope, expected = {}) {
  if (!validScope(scope, verifyScope) || !validId(id) || typeof dao?.get !== 'function') fail();
  await verifyScope();
  const row = await dao.get(id);
  await verifyScope();
  if (row?.id !== id || row.tenant_id !== scope.tenantId || !matches(row, expected)) fail();
  return row;
}
export async function confirmScopedCreate({ dao, values, scope, verifyScope }) {
  if (!validScope(scope, verifyScope) || typeof dao?.create !== 'function' || typeof dao?.get !== 'function') fail();
  await verifyScope();
  if (values.tenant_id !== undefined && values.tenant_id !== scope.tenantId) fail();
  const receipt = await dao.create({ ...values, tenant_id: scope.tenantId });
  if (!validId(receipt?.id)) fail();
  return readScopedRecord(dao, receipt.id, scope, verifyScope, values);
}
export async function confirmScopedUpdate({ dao, id, before = {}, values, scope, verifyScope }) {
  if (typeof dao?.update !== 'function') fail();
  await readScopedRecord(dao,id,scope,verifyScope,before);
  await verifyScope();
  const receipt = await dao.update(id,values);
  if (receipt?.id !== id) fail();
  return readScopedRecord(dao,id,scope,verifyScope,{...before,...values});
}
// A bounded, verified source-link lookup suppresses known duplicate attempts.
// Concurrent requests and legacy unlinked records still need backend uniqueness.
export async function findLinkedRecord({ dao, query, scope, verifyScope }) {
  if (!validScope(scope, verifyScope) || typeof dao?.filter !== 'function') fail();
  await verifyScope();
  const page = validatePage(await dao.filter({ ...query, tenant_id: scope.tenantId }, { limit: 2 }));
  await verifyScope();
  if (page.has_more || page.items.length > 1 || page.items.some(row => row.tenant_id !== scope.tenantId || !matches(row,query))) fail();
  if (!page.items.length) return null;
  return readScopedRecord(dao,page.items[0].id,scope,verifyScope,query);
}
export async function createLinkedRecordOnce({ dao, values, query, scope, verifyScope }) {
  const prior = await findLinkedRecord({dao,query,scope,verifyScope});
  if (prior) return { created: false, record: prior };
  return { created: true, record: await confirmScopedCreate({dao,values,scope,verifyScope}) };
}
// The legacy function reports fulfilled SendEmail calls and aggregate counts,
// not provider delivery or independently verifiable individual receipts.
export function emailSubmissionOutcome(response, emails) {
  try {
    const data = functionData(response);
    return Array.isArray(emails) && emails.length > 0 && new Set(emails).size === emails.length &&
      data.ok === true && data.sent === emails.length && Array.isArray(data.failed) && data.failed.length === 0 ? 'all_reported' : 'unknown_or_partial';
  } catch { return 'unknown_or_partial'; }
}

// A keyword match is a suggestion, not clinical assessment or authority to sign off.
// These follow-ups are only created after a confirmed participant note is saved.
export async function createShiftNoteReviewActions({ entities, analysis, noteId, noteText, participantName, staffName = '', entryDate,
  autoCreateActions = false, autoCreateRisks = false, now = new Date(), newId = () => crypto.randomUUID(), scope, verifyScope }) {
  const result = { risksCreated: 0, actionsCreated: 0, shiftTasksClosed: 0, failures: [] };
  if (!autoCreateActions && !autoCreateRisks) return result;
  if (!validId(noteId) || !participantName?.trim() || !noteText?.trim() || !entryDate) {
    result.failures.push('Follow-ups withheld until a participant note is confirmed saved.');
    return result;
  }
  try {
    const source = await readScopedRecord(entities.CommunicationEntry,noteId,scope,verifyScope,
      {entry_kind:'Shift Note',person_type:'Participant',person_name:participantName,entry_date:entryDate});
    // Employee endpoint trims text; direct note create stores the exact draft.
    if (source.body !== noteText && source.body !== noteText.trim()) fail();
  } catch { result.failures.push('Follow-ups withheld because independent source-note evidence could not be confirmed.'); return result; }
  const day = date => date.toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' });
  const date = entryDate;
  const responsible = staffName?.trim() || '';
  const confirm = async (entity, data, query, type, label) => {
    try {
      const outcome = await createLinkedRecordOnce({ dao: entities[entity], values: data, query, scope, verifyScope });
      if (outcome.created) result[type] += 1;
      else result.failures.push(label + ': related record already exists; review it instead of creating another.');
    } catch {
      result.failures.push(label + ': creation not confirmed. Review the register before retrying.');
    }
  };
  if (autoCreateRisks) for (const risk of new Map(analysis.detectedRisks.map(r => [r.label, r])).values()) {
    const id = 'RSK-SN-' + newId();
    const title = risk.label + ' — ' + participantName;
    await confirm('Risk', {
      title, report_type: 'Risk', risk_id: id, document_number: id,
      participant_name: participantName, category: risk.category === 'Behavioural' ? 'Participant' : risk.category, rating: risk.rating,
      status: 'Identified', owner: responsible, identified_date: date,
      description: 'Keyword suggestion, unassessed; review source note and proposed rating. Signal: ' + risk.keyword,
      source_entity_type: 'CommunicationEntry', source_entity_id: noteId,
    }, { title,source_entity_type:'CommunicationEntry',source_entity_id:noteId }, 'risksCreated', risk.label);
  }
  if (autoCreateActions) for (const action of new Map(analysis.detectedActions.map(a => [a.title,a])).values()) {
    const due = day(new Date(+now + (action.daysDue || 2) * 86400000));
    const title = action.title + ' — ' + participantName;
    await confirm('TodoTask', {
      title, task_type: 'Review Reminder', module: 'Shift Notes',
      assigned_to: responsible, task_date: date, due_date: due, priority: action.priority || 'High',
      status: 'Pending', notes: 'Suggested follow-up; review linked note and confirm responsibility: ' + action.phrase,
      linked_entity_type: 'CommunicationEntry', linked_entity_id: noteId,
    }, { title,task_type:'Review Reminder',linked_entity_type:'CommunicationEntry',linked_entity_id:noteId }, 'actionsCreated', action.title);
  }
  // Do not close any roster task or apply a signature from a free-text note.
  return result;
}

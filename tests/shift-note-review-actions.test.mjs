import test from 'node:test';
import assert from 'node:assert/strict';
import { createShiftNoteReviewActions } from '../src/lib/shiftNoteReviewActions.js';
import fs from 'node:fs';

const scope = { id: 'worker-a', tenantId: 'tenant-a', role: 'Employee' };
const sample = {
  scope, verifyScope: async () => {},
  noteId: 'confirmed-note', participantName: 'Mock person', staffName: 'Mock worker',
  noteText: 'Private narrative that must remain on the source note', entryDate: '2026-12-20',
  now: new Date('2026-12-20T23:00:00Z'), newId: () => 'unique-fixture',
  analysis: { detectedRisks: [{ keyword: 'aggression', label: 'Escalation', category: 'Behavioural', rating: 'High' }], detectedActions: [{ phrase: 'follow-up', title: 'Review', priority: 'Medium', daysDue: 1 }] },
  autoCreateActions: true, autoCreateRisks: true
};
const fixtures = (riskResult, taskResult) => {
  const writes = [], forbidden = () => { throw Error('Must not auto-update or sign off existing task'); };
  const makeDao = (type, receipt) => {
    const records = new Map();
    return { create: async values => { writes.push([type, values]); if (receipt instanceof Error) throw receipt;
      if (receipt?.id) records.set(receipt.id, { ...values, tenant_id: scope.tenantId, id: receipt.id });
      return receipt;
    }, get: async id => records.get(id), filter: async query => ({ items: [...records.values()].filter(row => Object.entries(query).every(([key,value]) => row[key] === value)), has_more: false }), update: forbidden };
  };
  return { writes, entities: {
    CommunicationEntry: { get: async id => ({ id, tenant_id: scope.tenantId, entry_kind: 'Shift Note', person_type: 'Participant', person_name: sample.participantName, body: sample.noteText, entry_date: sample.entryDate }) },
    Risk: makeDao('Risk', riskResult), TodoTask: makeDao('TodoTask', taskResult),
  } };
};
test('requires both a confirmed note identifier and participant before creating suggested follow-ups', async () => {
  for (const patch of [{ noteId: '' }, { participantName: '' }, { noteText: ' ' }]) {
    const f = fixtures({ id: 'risk' }, { id: 'task' });
    const result = await createShiftNoteReviewActions({ ...sample, ...patch, entities: f.entities });
    assert.equal(f.writes.length, 0); assert.equal(result.failures.length, 1);
  }
});
test('explicit opt-in only; never closes or signs off a task, and no copied clinical narrative', async () => {
  const f = fixtures({ id: 'risk' }, { id: 'task' });
  const disabled = await createShiftNoteReviewActions({ ...sample, autoCreateActions: false, autoCreateRisks: false, entities: f.entities });
  assert.equal(disabled.actionsCreated + disabled.risksCreated, 0);
  const result = await createShiftNoteReviewActions({ ...sample, entities: f.entities });
  assert.deepEqual(result, { risksCreated: 1, actionsCreated: 1, shiftTasksClosed: 0, failures: [] });
  assert.equal(f.writes[0][1].status, 'Identified');
  assert.equal(f.writes[0][1].category, 'Participant');
  assert.equal(f.writes[0][1].source_entity_id, 'confirmed-note');
  assert.equal(f.writes[1][1].status, 'Pending');
  assert.equal(f.writes[1][1].linked_entity_id, 'confirmed-note');
  assert.equal(f.writes[1][1].due_date, '2026-12-22');
  assert.doesNotMatch(JSON.stringify(f.writes), /Private narrative|signed_off|completed_by/);
});
test('rejected and malformed create responses do not increment confirmed counts', async () => {
  const f = fixtures(new Error('Denied'), {});
  const result = await createShiftNoteReviewActions({ ...sample, entities: f.entities });
  assert.equal(result.risksCreated, 0); assert.equal(result.actionsCreated, 0); assert.equal(result.shiftTasksClosed, 0); assert.equal(result.failures.length, 2);
  const partial = fixtures({ id: 'risk' }, new Error('Denied'));
  const result2 = await createShiftNoteReviewActions({ ...sample, entities: partial.entities });
  assert.equal(result2.risksCreated, 1); assert.equal(result2.actionsCreated, 0); assert.equal(result2.failures.length, 1);
});
test('duplicate keyword variants create at most one identified risk suggestion per label', async () => {
  const f = fixtures({ id: 'risk' }, {});
  const result = await createShiftNoteReviewActions({ ...sample, autoCreateActions: false, analysis: { ...sample.analysis, detectedRisks: [...sample.analysis.detectedRisks, { ...sample.analysis.detectedRisks[0], keyword: 'aggressive' }] }, entities: f.entities });
  assert.equal(result.risksCreated, 1); assert.equal(f.writes.length, 1);
});
test('note screen retains regulated note history, requires selected email recipients and distinguishes progress and email status', () => {
  const source = fs.readFileSync(new URL('../src/components/communications/ShiftNotes.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /CommunicationEntry\.delete/);
  assert.match(source, /lifecycle_status: 'Archived'/);
  assert.match(source, /selectedManagers\.length/);
  assert.match(source, /n\.email_sent/);
  assert.doesNotMatch(source, /GoalProgressNote\.(?:create|update)|dao: base44\.entities\.GoalProgressNote/);
  assert.match(source,/goal_note_created: false/);
  assert.ok(source.indexOf('if (!noteGoalFree') < source.indexOf('UploadPrivateFile'));
  assert.match(source, /await confirmScopedUpdate/);
  assert.match(source, /uncertainPrimary/);
  assert.doesNotMatch(source, /Management email confirmed'/);
});
test('repeated suggestion request on the same source does not create duplicate risks or tasks',async()=>{
  const f=fixtures({id:'risk'}, {id:'task'});
  const first=await createShiftNoteReviewActions({...sample,entities:f.entities});
  assert.equal(first.risksCreated+first.actionsCreated,2);
  const second=await createShiftNoteReviewActions({...sample,entities:f.entities});
  assert.equal(second.risksCreated+second.actionsCreated,0);
  assert.equal(f.writes.length,2);
  assert.equal(second.failures.length,2);
});
test('unknown/mismatched persisted source or echoed downstream receipt cannot confirm review actions',async()=>{
  const f=fixtures({id:'risk'}, {id:'task'});
  f.entities.CommunicationEntry.get=async id=>({id,tenant_id:'different',entry_kind:'Shift Note',person_type:'Participant',person_name:sample.participantName,body:sample.noteText,entry_date:sample.entryDate});
  let r=await createShiftNoteReviewActions({...sample,entities:f.entities});
  assert.equal(r.risksCreated+r.actionsCreated,0); assert.equal(f.writes.length,0);
  const g=fixtures({id:'risk'}, {id:'task'});
  g.entities.Risk.get=async()=>undefined;
  r=await createShiftNoteReviewActions({...sample,entities:g.entities});
  assert.equal(r.risksCreated,0); assert.equal(r.actionsCreated,1);
  assert.equal(g.writes.length,2);
});

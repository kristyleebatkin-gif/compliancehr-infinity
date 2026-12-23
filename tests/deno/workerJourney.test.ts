import { assertEquals } from 'jsr:@std/assert@1';
import { buildWorkerJourney } from '../../base44/shared/workerJourney.ts';

const today = '2026-12-23';
const empty = { profile: {}, documents: [], certificates: [], completions: [], modules: [], buddyShifts: 0, unconfirmed: 0, goals: 0, tasks: 0, contracts: 0, descriptions: 0, review: null };
const step = (input: any, key: string) => buildWorkerJourney({ ...empty, ...input }, today).find((s: any) => s.key === key)!;

Deno.test('a new worker sees what is missing, by name, and nothing is marked done', () => {
  const steps = buildWorkerJourney(empty, today);
  assertEquals(steps.filter((s: any) => s.state === 'done').length, 0);
  assertEquals(step({}, 'licences').detail.includes('NDIS Worker Screening'), true);
});
Deno.test('records on file complete a step; an expired record does not', () => {
  const doc = (title: string, expiry_date = '2027-06-01') => ({ title, document_type: 'Other', expiry_date });
  const all = ['NDIS Worker Screening Clearance', 'Blue Card', 'First Aid Certificate', 'CPR Certificate'];
  assertEquals(step({ documents: all.map((t) => doc(t)) }, 'licences').state, 'done');
  const expired = step({ documents: all.map((t) => doc(t, t.startsWith('CPR') ? '2026-12-01' : '2027-06-01')) }, 'licences');
  assertEquals(expired.state, 'todo');
  assertEquals(expired.detail, 'Expired: CPR.');
});
Deno.test('a renewed record beats the old expired copy, and unverified or revoked certificates do not count', () => {
  const two = [{ title: 'CPR Certificate', expiry_date: '2025-01-01' }, { title: 'CPR Certificate', expiry_date: '2027-08-01' }];
  assertEquals(step({ documents: two }, 'licences').detail.includes('CPR'), false);
  assertEquals(step({ certificates: [{ module_title: 'CPR Certificate', status: 'Revoked' }] }, 'licences').detail.includes('CPR'), true);
  assertEquals(step({ certificates: [{ module_title: 'CPR Certificate', status: 'Pending Verification' }] }, 'licences').detail.includes('CPR'), true);
});
Deno.test('records expiring within 30 days are flagged but still count', () => {
  const docs = ['NDIS Worker Screening', 'Blue Card', 'First Aid Certificate', 'CPR Certificate'].map((title) => ({ title, expiry_date: '2027-01-10' }));
  assertEquals(step({ documents: docs }, 'licences').state, 'soon');
});
Deno.test('mandatory training counts only active mandatory modules matched by id', () => {
  const modules = [{ id: 'a', title: 'Hand hygiene' }, { id: 'b', title: 'Manual handling' }];
  assertEquals(step({ modules, completions: [{ training_module_id: 'a', status: 'Completed' }] }, 'training').detail, '1 of 2 done. Next: Manual handling.');
  assertEquals(step({ modules, completions: [{ training_module_id: 'a' }, { training_module_id: 'b', expiry_date: '2026-01-01' }] }, 'training').state, 'todo');
});
Deno.test('a signed contract, an acknowledged position description and code of conduct complete their steps', () => {
  assertEquals(step({}, 'contract').detail, 'Still needed: Employment contract, Position description.');
  assertEquals(step({ contracts: 1, descriptions: 1 }, 'contract').state, 'done');
  assertEquals(step({ documents: [{ title: 'NDIS Code of Conduct Acknowledgement' }] }, 'conduct').detail, 'Still needed: NDIS Practice Standards.');
});
Deno.test('open tasks are counted', () => {
  assertEquals(step({ tasks: 3 }, 'tasks').detail, '3 open tasks.');
  assertEquals(step({}, 'tasks').state, 'info');
});
Deno.test('an overdue 12-month review and unconfirmed shifts need action', () => {
  assertEquals(step({ review: { scheduled_review_date: '2026-12-01' } }, 'review').state, 'todo');
  assertEquals(step({ unconfirmed: 2 }, 'shifts').detail, '2 shifts to confirm.');
});

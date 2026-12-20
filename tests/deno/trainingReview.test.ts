import { requestTrainingReview } from '../../base44/shared/trainingReview.ts';
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
const learner = { id: 'u1', email: 'u1@example.test', role: 'Employee' };
const values = { training_module_id: 'LMS-1', module_title: 'Practice', practice_score: 100, status: 'Current', certificate_number: 'FORGED', staff_id: 'other', score: 100 };
function fixture({ profiles = [{ id: 's1', full_name: 'Learner' }], existing = [], receipt = true } = {}) {
  let created: any = null;
  const entities = { StaffProfile: { filter: async () => ({ items: profiles }) }, Certificate: { filter: async () => ({ items: existing }), create: async (payload: any) => { created = payload; return receipt ? { id: 'c1', ...payload } : {}; } } };
  return { entities, written: () => created };
}
Deno.test('learner submission creates only a pending review request, ignores forged issuance fields', async () => {
  const f = fixture();
  const row = await requestTrainingReview(f.entities, learner, values);
  assertEquals(row.status, 'Pending Verification');
  assertEquals(row.staff_id, 's1');
  for (const key of ['certificate_number', 'score', 'issue_date', 'expiry_date', 'issued_by']) assertEquals(f.written()[key], undefined);
});
Deno.test('pending request is reused; unconfirmed writes and ambiguous identities fail', async () => {
  const existing = { id: 'c1', staff_id: 's1', training_module_id: 'LMS-1', status: 'Pending Verification' };
  const f = fixture({ existing: [existing] });
  assertEquals(await requestTrainingReview(f.entities, learner, values), existing);
  assertEquals(f.written(), null);
  await assertRejects(() => requestTrainingReview(fixture({ receipt: false }).entities, learner, values), Error, 'not confirmed');
  await assertRejects(() => requestTrainingReview(fixture({ profiles: [{ id: 's1', full_name: 'A' }, { id: 's2', full_name: 'B' }] }).entities, learner, values), Error, 'unique');
});

import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { saveEmployeeCommunication } from '../../base44/shared/employeeCommunicationAccess.ts';
const user = { id: 'synthetic-user', full_name: 'Synthetic worker', email: 'fixture@example.invalid' };
const values = { entry_kind: 'Shift Note', body: 'Synthetic note', entry_date: '2026-12-20' };
function fixture(note, register) {
  const calls = [];
  const entities = {
    CommunicationEntry: { create: async data => { calls.push(['note', data]); return note; } },
    Register: { create: async data => { calls.push(['register', data]); if (register instanceof Error) throw register; return register; } },
  };
  return { calls, base44: { asServiceRole: { entities } } };
}
Deno.test('an unconfirmed primary communication does not attempt to record a register receipt', async () => {
  const f = fixture({}, { id: 'r' });
  await assertRejects(() => saveEmployeeCommunication(f.base44, user, values));
  assertEquals(f.calls.length, 1);
});
Deno.test('primary note is retained and returned if the register write fails after commit', async () => {
  const f = fixture({ id: 'n' }, new Error('fixture failure')); let warned = 0;
  const record = await saveEmployeeCommunication(f.base44, user, values, () => warned++);
  assertEquals(record.id, 'n'); assertEquals(warned, 1); assertEquals(f.calls.length, 2);
  assertEquals(f.calls[0][1].employee_author_id, user.id);
});
Deno.test('register receipt is confirmed only when the returned identifier exists', async () => {
  for (const [receipt, expected] of [[{}, 1], [{ id: 'r' }, 0]]) {
    const f = fixture({ id: 'n' }, receipt); let warned = 0;
    await saveEmployeeCommunication(f.base44, user, values, () => warned++);
    assertEquals(warned, expected);
  }
});

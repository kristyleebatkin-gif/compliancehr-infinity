import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = file => readFile(new URL('../'+file, import.meta.url), 'utf8');
test('module overview persists only complete verified snapshots; partial or failed sources stay unknown', async () => {
  const backend = await read('base44/functions/liveModuleOverview/entry.ts');
  assert.match(backend,/modules\.filter\(module => module\.scan_state === 'verified'\)/);
  assert.match(backend,/if \(snapshotRows\.length\) \{/);
  assert.match(backend,/snapshot_write_state: snapshotWriteState/);
  assert.match(backend,/incomplete_modules:/);
  assert.doesNotMatch(backend,/total: 0, breakdown/);
});
test('dashboard visibly distinguishes source and snapshot failure, scopes current and historical data', async () => {
  const ui = await read('src/components/dashboard/LiveDashboards.jsx');
  for(const label of ['Count unavailable', 'Daily status history could not be confirmed saved', 'previous check, not current data']) assert.ok(ui.includes(label));
  assert.match(ui,/payload\.tenant_id !== tenant/);
  assert.match(ui,/snapshot\?\.identity === identity/);
  assert.match(ui,/ModuleDailyStatus\.filter\(\{ tenant_id: tenant \}/);
  assert.match(ui,/row\.tenant_id !== tenant/);
  assert.match(ui,/Historical Verification/);
  assert.match(ui,/isAuthenticated \? trackerActor/);
  assert.match(ui,/persistence has not been independently verified/);
  assert.match(ui,/page\.has_more === true && !cursor/);
  assert.doesNotMatch(ui,/ModuleDailyStatus\.list/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/components/operations/Frontline60SecondFieldBar.jsx',import.meta.url),'utf8');

test('rapid shift note does not claim progress or delivery from typed goal context',()=>{
  assert.match(source,/goal: goalContext/);
  assert.match(source,/goal_note_created: false/);
  assert.doesNotMatch(source,/goal_note_created: Boolean|lifecycle_status: 'Delivered'|ParticipantGoalProgress\.filter|rapid-goals-list/);
  assert.match(source,/Historical goal context is unverified; no goal progress linkage was requested/);
  assert.match(source,/Context only; this does not update the goal register/);
});
test('rapid shift note verifies actor, unique tenant participant and persisted note before success',()=>{
  assert.match(source,/actorScope\(await base44.auth.me\(\)\)/);
  assert.match(source,/tenant_id: scope.tenantId/);
  assert.match(source,/matches.length !== 1/);
  assert.match(source,/readScopedRecord\(base44.entities.ParticipantProfile/);
  assert.ok(source.indexOf('await readScopedRecord(')<source.indexOf('await confirmScopedCreate('));
  assert.ok(source.indexOf('await confirmScopedCreate(')<source.indexOf('setSavedBanner(goalContext'));
});
test('rapid shift note retains an uncertain draft and suppresses duplicate retry in the open form',()=>{
  assert.match(source,/if \(saveLock.current \|\| uncertainSave\) return/);
  assert.match(source,/if \(attemptedWrite\) \{\s*setUncertainSave\(true\);\s*setSaveError\(UNCONFIRMED_WRITE\)/);
  assert.match(source,/disabled=\{submitting \|\| uncertainSave/);
});

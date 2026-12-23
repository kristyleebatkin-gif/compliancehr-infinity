import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rules = (name) => JSON.parse(readFileSync(new URL(`../base44/entities/${name}.jsonc`, import.meta.url), 'utf8')).rls;
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('access rules never rely on a business field that logins do not have and people could set themselves', () => {
  for (const e of ['AuditLog', 'BusinessDetails', 'Notification', 'Tenant', 'TenantMembership']) {
    assert.doesNotMatch(JSON.stringify(rules(e)), /user\.data\.organisation_id/, e);
    assert.match(JSON.stringify(rules(e)), /user\.data\.tenant_id/, e);
  }
});
test('remote access records are limited to owners, administrators and compliance leads of the same business', () => {
  const r = rules('RemoteAccessSession');
  for (const op of ['create', 'read', 'update', 'delete']) {
    const s = JSON.stringify(r[op]);
    assert.match(s, /Provider Administrator/); assert.match(s, /data\.tenant_id/); assert.doesNotMatch(s, /"Employee"|"Participant"/);
    assert.ok(r[op].$and, op + ' needs both a role and a business');
  }
});
test('email attachments must belong to the sender and automations need a manager', () => {
  assert.match(src('base44/functions/sendProfessionalEmail/entry.ts'), /attachmentAllowed\(/);
  assert.match(src('base44/functions/runAutomations/entry.ts'), /hasAnyRole\(user, MANAGEMENT_ROLES\)/);
});
test('the pre-shift safety ticks start empty and no participant is chosen for the worker', () => {
  const s = src('src/components/operations/Frontline60SecondFieldBar.jsx');
  assert.doesNotMatch(s, /ppeAndEnvironmentSafe: true/); assert.doesNotMatch(s, /participant_name: pList\[0\]/); assert.doesNotMatch(s, /escalated to Incident Clinic/);
});

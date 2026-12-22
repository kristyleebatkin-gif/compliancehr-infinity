import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync(new URL('../src/pages/RemoteAccessVpnHub.jsx', import.meta.url), 'utf8');
const directory = fs.readFileSync(new URL('../src/lib/moduleDirectory.js', import.meta.url), 'utf8');

test('remote access register does not claim live gateway enforcement or successful session revocation', () => {
  assert.doesNotMatch(page, /Access Revoked Instantly|instant session kill-switch|Remote Access Restored|Direct browser sessions \(no VPN client needed\)/);
  assert.match(page, /No live gateway session was changed/);
  assert.match(page, /actual access must be managed separately/);
  assert.match(page, /connection not verified/);
  assert.match(directory, /remote-access.*live gateway or VPN enforcement is not verified/);
});

test('remote policy display distinguishes unknown MFA and gateway requirements and matches status button to action', () => {
  assert.match(page, /item\.ip_allowlist_rule \|\| 'Not recorded'/);
  assert.match(page, /item\.mfa_verified === true \? 'Required by policy' : item\.mfa_verified === false \? 'Optional by policy' : 'Not recorded'/);
  assert.match(page, /item\.status === 'Revoked' \? 'Active' : 'Revoked'/);
  assert.match(page, /item\.status === 'Revoked' \? \(\s*<>[\s\S]*?<span>Mark active<\/span>[\s\S]*?<span>Mark revoked<\/span>/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onlineCaptureScope } from '../src/lib/offlineCapture.js';

const source = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const active = { id:'person-a', tenant_id:'business-a', account_status:'Active', access_approved:true };

test('field capture requires explicit approved active user and unambiguous business context', () => {
  assert.equal(onlineCaptureScope(active), JSON.stringify(['person-a','business-a']));
  assert.equal(onlineCaptureScope({...active, tenant_id: undefined, data: {tenant_id:'business-b'}}), JSON.stringify(['person-a','business-b']));
  for (const user of [null, {...active,id:''}, {...active,tenant_id:''}, {...active,data:{tenant_id:'business-b'}}, {...active,account_status:'Suspended'}, {...active,access_approved:false}, {...active,access_approved:undefined}]) {
    assert.equal(onlineCaptureScope(user), null);
  }
  assert.notEqual(onlineCaptureScope(active),onlineCaptureScope({...active,id:'person-b'}));
  assert.notEqual(onlineCaptureScope(active),onlineCaptureScope({...active,tenant_id:'business-b'}));
});

test('legacy queue remains untouched and cannot be read, displayed, discarded or replayed on reconnect', () => {
  const hook = source('src/lib/offlineCapture.js');
  const page = source('src/components/safety/OfflineFieldCapture.jsx');
  for (const content of [hook,page]) {
    assert.doesNotMatch(content, /localStorage|sessionStorage|indexedDB|queueCapture|flushQueue|getQueue|removeQueued|\.entities\.|recordSafetyEvent/);
  }
  assert.match(hook,/addEventListener\('online', refresh\)/);
  assert.match(page,/not displayed, deleted or automatically transferred/);
});

test('field capture reuses canonical safeguards only while online and role/tenant permitted', () => {
  const page = source('src/components/safety/OfflineFieldCapture.jsx');
  assert.match(page,/online && canTakeFive && section === 'takefive' && <TakeFiveRegister key=\{scope\}/);
  assert.match(page,/online && canChecks && section === 'checks' && <SafetyChecksLog key=\{scope\}/);
  assert.match(page,/can\('risks'\)/);
  assert.match(page,/can\('emergency-response'\)/);
  assert.doesNotMatch(page,/safe_to_proceed|result:\s*['"]Pass|administrators alerted|syncs to the register/);
  const takeFive = source('src/components/safety/TakeFiveRegister.jsx');
  assert.match(takeFive,/safe_to_proceed: false/);
  assert.match(takeFive,/validateTakeFive\(form\)/);
  assert.match(source('src/components/emergency/SafetyChecksLog.jsx'),/Completed checks require performer\/date/);
});

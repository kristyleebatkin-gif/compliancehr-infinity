import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSafetyRegister } from '../src/lib/safetyRegisterRead.js';
const source = file => fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('complete front-end register pages reject missing cursor, duplicate IDs and malformed records', async () => {
  const page = await readSafetyRegister({filter:async(q,o)=>o.cursor?{items:[{id:'b'}]}:{items:[{id:'a'}],next_cursor:'more'}});
  assert.deepEqual(page,[{id:'a'},{id:'b'}]);
  await assert.rejects(()=>readSafetyRegister({filter:async()=>({items:[],has_more:true})}));
  await assert.rejects(()=>readSafetyRegister({filter:async()=>({items:[{id:'a'}],next_cursor:'same'})}));
  await assert.rejects(()=>readSafetyRegister({filter:async()=>({items:[{}]})}));
});
test('incident follow-up paths reuse controlled command and do not calculate statutory deadline or risk rating', () => {
  for (const file of ['src/pages/Incidents.jsx','src/components/incidents/IncidentImprovementLink.jsx']) {
    const s=source(file);
    assert.match(s,/prepareIncidentFollowUp/); assert.doesNotMatch(s,/fiveDayDue|riskRating|1-Click.*Escalation/);
  }
  assert.doesNotMatch(source('src/pages/IncidentDetail.jsx'),/Incident\.delete/);
});
test('feedback records are ID-linked, not copied to general diary or falsely reported as notified', () => {
  const s=source('src/pages/Feedback.jsx');
  assert.match(s,/participant_id: profile.id/); assert.match(s,/staff_profile_id: profile.id/); assert.doesNotMatch(s,/CommunicationEntry\.create|Notification\.create|Feedback\.delete/);
  assert.match(s,/if \(!outcome\?\.trim\(\)\) return/);
});
test('legacy safety spreadsheet bulk writes are paused while exports use scoped paginated reads', () => {
  const s=source('base44/functions/safetyRegisters/entry.ts');
  assert.match(s,/safetyPages\(base44.entities/); assert.match(s,/status: 409/);
  assert.doesNotMatch(s,/\.update\(|\.create\(|fetch\(fileRef/);
});

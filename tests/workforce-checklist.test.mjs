import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { availabilityForDate, approvedLeaveForShift } from '../src/lib/rostering.js';
import { checklistReferenceRows, safeChecklistCell } from '../src/lib/checklistReferenceExport.js';
const source = p => fs.readFileSync(new URL('../' + p,import.meta.url),'utf8');
const d='2026-12-21', next='2026-12-22';
const avail = { staff_name:'Worker',staff_profile_id:'s1',type:'Available',date:d,start_time:'08:00',end_time:'12:00' };
test('partial overlapping availability is not whole shift availability; archived and unlinked records not affirmative', () => {
  assert.equal(availabilityForDate([avail],'Worker','11:00','15:00',d),'none');
  assert.equal(availabilityForDate([avail],'Worker','09:00','11:00',d),'available');
  assert.equal(availabilityForDate([{...avail,archived:true}],'Worker','09:00','11:00',d),'none');
  assert.equal(availabilityForDate([{...avail,staff_profile_id:''}],'Worker','09:00','11:00',d),'none');
});
test('overnight availability requires both dates; next-day unavailability blocks', () => {
  const all = {...avail,all_day:true};
  assert.equal(availabilityForDate([all],'Worker','22:00','06:00',d),'none');
  assert.equal(availabilityForDate([all,{...all,date:next}],'Worker','22:00','06:00',d),'available');
  assert.equal(availabilityForDate([all,{...all,date:next,type:'Unavailable'}],'Worker','22:00','06:00',d),'unavailable');
  const leave={staff_name:'Worker',status:'Approved',start_date:next,end_date:next};
  assert.equal(approvedLeaveForShift([leave],'Worker',d,'22:00','06:00'),true);
  assert.equal(approvedLeaveForShift([leave],'Worker',d,'22:00','00:00'),false);
  assert.equal(approvedLeaveForShift([{...leave,status:'Pending'}],'Worker',d,'22:00','06:00'),false);
});
test('source check: assessment defaults and exports do not auto-approve, auto-file or fabricate signatures', () => {
  const schema=JSON.parse(source('base44/entities/Checklist.jsonc'));
  assert.equal(schema.properties.ndis_compliant.default,false);
  assert.equal(schema.properties.approval_status.default,'Pending Approval');
  const page=source('src/pages/Checklists.jsx');
  assert.doesNotMatch(page,/autoFileToVaultAndCompanySafe|autoSaveToProfilesVaultAndSafe|done: true|Digitally Signed/);
  const rows=checklistReferenceRows({id:'example',title:'Example',status:'Approved',items:[{text:'Task',done:true}]});
  assert.equal(rows[0].value,'REFERENCE ONLY — independent review required');
  assert.equal(rows.find(r => r.field==='Recorded status (unverified)').value,'Approved');
  assert.equal(safeChecklistCell('<script>'), '&lt;script&gt;');
  assert.equal(safeChecklistCell('=SUM(1,2)', true), '&#39;=SUM(1,2)');
});
test('workforce direct mutation rules require service role; no front-end arbitrary leave writes', () => {
  for (const name of ['LeaveRequest','StaffAvailability']) {
    const {rls}=JSON.parse(source('base44/entities/'+name+'.jsonc'));
    for (const action of ['create','update','delete']) assert.equal(rls[action].$and[0].user_condition.role,'__service_role_only__');
  }
  assert.doesNotMatch(source('src/pages/HrHub.jsx'),/LeaveRequest\.(create|update)/);
  assert.doesNotMatch(source('src/components/rostering/MyAvailability.jsx'),/StaffAvailability\.(create|delete)/);
});

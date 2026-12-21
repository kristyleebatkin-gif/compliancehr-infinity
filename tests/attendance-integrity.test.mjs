import test from 'node:test';
import assert from 'node:assert/strict';
import { brisbaneStamp, unclosedAttendance, currentRollCallStatus, rollCallSummary, attendanceElapsed, validateAttendanceSignIn, selectRollCallRecords, assessmentRating, validateTakeFive } from '../src/lib/attendanceIntegrity.js';
test('Brisbane calendar date crosses midnight independently from UTC', () => {
  assert.deepEqual(brisbaneStamp(new Date('2026-12-20T15:23:00Z')), {date:'2026-12-21',time:'01:23'});
});
test('unaccounted and ambiguous records remain unclosed until a departure is recorded', () => {
  assert.equal(unclosedAttendance({emergency_accountability_status:'Not Accounted For'}),true);
  assert.equal(unclosedAttendance({emergency_accountability_status:'Off Site'}),true);
  assert.equal(unclosedAttendance({time_out:'15:00'}),false);
});
test('prior emergency observations do not count towards a new roll call', () => {
  const rows=[{emergency_event_id:'old',emergency_accountability_status:'Accounted For'},{emergency_event_id:'current',emergency_accountability_status:'Not Accounted For'},{emergency_event_id:'current',emergency_accountability_status:'Accounted For'}];
  assert.equal(currentRollCallStatus(rows[0],'current'),'Unconfirmed');
  assert.deepEqual(rollCallSummary(rows,'current'),{total:3,accounted:1,missing:1,unconfirmed:1});
});
test('initial attendance remains in the roll-call snapshot even if subsequently signed out or transferred', () => {
  const rows=[{id:'1',site:'B',time_out:'16:00'},{id:'2',site:'A'},{id:'3'},{id:'4',site:'B'},{id:'5',site:'A',time_out:'15:00'}];
  assert.deepEqual(selectRollCallRecords(rows,'A',['1']).map(r=>r.id),['1','2','3']);
});
test('elapsed attendance uses actual dates and times, not fabricated paid hours', () => {
  assert.equal(attendanceElapsed({date:'2026-12-20',time_in:'23:30'},'2026-12-21','01:00'),1.5);
  assert.equal(attendanceElapsed({date:'2026-12-21',time_in:'09:00'},'2026-12-21','08:00'),undefined);
  assert.equal(attendanceElapsed({date:'2026-12-19',time_in:'09:00'},'2026-12-21','08:00'),undefined);
  assert.equal(attendanceElapsed({date:'2026-12-21',time_in:'not a time'},'2026-12-21','08:00'),undefined);
});
test('sign-in requires real site, typed acknowledgement and explicit checks', () => {
  const form={visitor_name:'Test Person',site:'Test Site',digital_signature:'Test Person',ack_privacy:true,ack_confidentiality:true,ack_whs:true,ack_emergency:true,ack_conditions:true};
  assert.equal(validateAttendanceSignIn(form),'');
  assert.ok(validateAttendanceSignIn({...form,ack_emergency:false}));
  assert.ok(validateAttendanceSignIn({...form,digital_signature:''}));
});
test('risk matrix calculates consistent rating and blocks unassessed and high residual risks', () => {
  assert.equal(assessmentRating('Rare','Minor'),'Low');
  assert.equal(assessmentRating('Almost Certain','Severe'),'Critical');
  assert.equal(assessmentRating('','Severe'),'');
  const base={task:'test',worker_name:'worker',location:'site',assessment_date:'2020-01-01',likelihood:'Rare',consequence:'Minor',hazards_identified:'hazard',potential_harm:'harm',control_measures:'control',residual_risk:'Low',status:'Completed',safe_to_proceed:true};
  assert.equal(validateTakeFive(base),'');
  assert.ok(validateTakeFive({...base,residual_risk:'High'}));
  assert.equal(validateTakeFive({...base,residual_risk:'High',status:'Escalated',safe_to_proceed:false}),'');
  assert.ok(validateTakeFive({...base,status:'Draft'}));
  assert.ok(validateTakeFive({...base,control_measures:''}));
});

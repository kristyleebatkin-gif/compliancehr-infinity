import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rosterConflictPairs, rosterInterval, findInvalidRosterTimes } from '../src/lib/rosterCollision.js';
import { findShiftConflicts } from '../src/lib/rostering.js';
import { findDoubleBookings, findSkillMismatches } from '../src/lib/rosterValidation.js';
import { groupTimesheetEvidence, timesheetEvidence, timesheetWeekEnd } from '../src/lib/timesheetEvidence.js';

const shift=(id,extra={})=>({id,tenant_id:'t1',staff_profile_id:'s1',employee_name:'Worker',date:'2026-12-21',start_time:'22:00',end_time:'03:00',status:'Scheduled',...extra});
test('overnight roster clashes consistent between calendar, validation and sign-off',()=>{
 const a=shift('a'),b=shift('b',{date:'2026-12-22',start_time:'02:00',end_time:'06:00',employee_name:'Changed label'});
 assert.equal(findDoubleBookings([a,b]).length,1);
 assert.deepEqual([...findShiftConflicts([a,b])],['a','b']);
 assert.equal(rosterConflictPairs([a,{...b,start_time:'03:00'}]).length,0);
});
test('distinct staff IDs with same display name are not merged; legacy name potential clashes are retained',()=>{
 const a=shift('a'),b=shift('b',{staff_profile_id:'s2'});
 assert.equal(rosterConflictPairs([a,b]).length,0);
 assert.equal(rosterConflictPairs([a,{...b,staff_profile_id:'',employee_name:' worker '}]).length,1);
 assert.equal(rosterConflictPairs([a,{...b,staff_profile_id:'s1',tenant_id:'t2'}]).length,0);
 assert.equal(rosterConflictPairs([a,{...b,staff_profile_id:'s1',status:'Cancelled'}]).length,0);
});
test('same-time, malformed hours and impossible dates are invalid rather than clear',()=>{
 const a=shift('a',{end_time:'22:00'}), b=shift('b',{date:'2026-02-30'}), c=shift('c',{start_time:'27:30'});
 assert.equal(rosterInterval(a),null); assert.equal(rosterInterval(b),null); assert.equal(rosterInterval(c),null);
 assert.equal(findInvalidRosterTimes([a,b,c]).length,3);
 assert.equal(rosterConflictPairs([a,shift('d')]).length,1);
});
test('participant identity takes precedence over a shared label',()=>{
 const a=shift('a',{staff_profile_id:'s1',participant_id:'p1',participant_name:'Same'}), b=shift('b',{staff_profile_id:'s2',participant_id:'p2',participant_name:'Same'});
 assert.equal(rosterConflictPairs([a,b]).length,0);
 assert.equal(rosterConflictPairs([a,{...b,participant_id:'p1',participant_name:'Changed'}])[0].field,'participant_name');
});
test('skill evidence prefers linked profile, flags missing or ambiguous identity',()=>{
 const a=shift('a',{participant_id:'p1',participant_name:'Participant'});
 const p=[{id:'p1',full_name:'Other name',medications_dosage:'required'}];
 const staff=[{id:'s2',full_name:'Worker',skills:'medication'},{id:'s1',full_name:'Worker',skills:'first aid'}];
 assert.equal(findSkillMismatches([a],staff,p).length,1);
 assert.equal(findSkillMismatches([a],[{id:'s1',skills:'medication'}],p).length,0);
 assert.equal(findSkillMismatches([a],[],p).length,1);
});
test('timesheet evidence does not substitute roster hours or billing rates for wages',()=>{
 const a=shift('a',{status:'Completed',billable_rate:90,break_minutes:30});
 const row=timesheetEvidence(a);
 assert.equal(row.planned,5);assert.equal(row.observed,null);
 assert.match(row.issues,/clock evidence/);assert.equal('pay' in row,false);assert.equal('rate' in row,false);
 const clocked=timesheetEvidence({...a,clock_in:'2026-12-21T22:05:00+10:00',clock_out:'2026-12-22T03:00:00+10:00'});
 assert.equal(clocked.observed,295/60);
 assert.equal(timesheetEvidence({...a,clock_in:'2026-12-21T22:05',clock_out:'2026-12-22T03:00'}).observed,null);
});
test('timesheet same names remain separate, unlinked records not merged',()=>{
 const groups=groupTimesheetEvidence([shift('a'),shift('b',{staff_profile_id:'s2'}),shift('c',{staff_profile_id:''}),shift('d',{staff_profile_id:''}),shift('e',{employee_name:'Changed'})]);
 assert.equal(groups.length,4);assert.equal(groups.find(g=>g.key==='staff:s1').rows.length,2);
 assert.equal(groups.find(g=>g.key==='staff:s1').name,'Linked employee — names differ');
});
test('Monday bounds avoid timezone drift and reject invalid/non-Monday dates',()=>{
 assert.equal(timesheetWeekEnd('2026-12-21'),'2026-12-27'); assert.equal(timesheetWeekEnd('2026-12-28'),'2027-01-03');
 assert.equal(timesheetWeekEnd('2026-12-22'),null); assert.equal(timesheetWeekEnd('2026-02-30'),null);
});

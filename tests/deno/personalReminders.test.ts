import {assertEquals} from 'jsr:@std/assert';
import {shiftNoteStage,shiftNoteTiming,shiftEndEvidence,strictClockInstant,exactTenantIdentity,verifiedReminderMembership,reminderOrganisation,shiftBelongsTo,exactEmail,localTime,taskDueStatus,uniqueProfile} from '../../base44/shared/personalReminders.ts';
Deno.test('reminders are only matched to explicit complete addresses',()=>{
  assertEquals(exactEmail('Alex <alex@example.com>','alex@example.com'),false);
  assertEquals(exactEmail(['other@example.com','ALEX@example.com'],'alex@example.com'),true);
  assertEquals(exactEmail('alex@example.com.au','alex@example.com'),false);
  assertEquals(uniqueProfile([{email:'alex@example.com'},{email:'alex@example.com'}],'alex@example.com'),null);
});
Deno.test('roster reminder requires exact linked profile ID and label',()=>{
  const profile={id:'a',full_name:'Alex'};
  assertEquals(shiftBelongsTo({employee_name:'Alex'},profile,'worker'),false);
  assertEquals(shiftBelongsTo({employee_name:'Alex',staff_profile_id:'b'},profile,'worker'),false);
  assertEquals(shiftBelongsTo({employee_name:'Alex',staff_profile_id:'a'},profile,'worker'),true);
  assertEquals(shiftBelongsTo({participant_name:'Alex',participant_id:'a'},profile,'participant'),true);
});
Deno.test('shift notes follow 15-minute, 24-hour and 48-hour thresholds for completed overnight shifts',()=>{
  const s={date:'2026-12-20',start_time:'22:00',end_time:'06:00',status:'Completed'};
  const end=localTime('2026-12-21','06:00')!;
  assertEquals(shiftNoteStage(s,end+14*60000),null);
  assertEquals(shiftNoteStage(s,end+15*60000),15);
  assertEquals(shiftNoteStage(s,end+24*3600000),24);
  assertEquals(shiftNoteStage(s,end+48*3600000),48);
  assertEquals(shiftNoteStage({...s,status:'Cancelled'},end+48*3600000),null);
});
Deno.test('completed or archived tasks never surface as due',()=>{
  assertEquals(taskDueStatus({status:'Completed',due_date:'2026-12-20'},'2026-12-21','2026-12-28'),null);
  assertEquals(taskDueStatus({status:'Open',due_date:'2026-12-20'},'2026-12-21','2026-12-28'),'overdue');
});

Deno.test('shift note actual finish takes precedence with exact millisecond boundaries',()=>{
  const shift={date:'2026-12-20',start_time:'22:00',end_time:'06:00',status:'Completed',clock_in:'2026-12-20T12:00:00Z',clock_out:'2026-12-21T07:20:00+10:00'};
  const end=Date.parse(shift.clock_out);
  assertEquals(shiftEndEvidence(shift),{end,basis:'clock-out'});
  for(const [ms,before,at] of [[15*60000,null,15],[24*3600000,15,24],[48*3600000,24,48]]){
    assertEquals(shiftNoteStage(shift,end+ms-1),before);
    assertEquals(shiftNoteStage(shift,end+ms),at);
    assertEquals(shiftNoteStage(shift,end+ms+1),at);
  }
});
Deno.test('present malformed actual timestamp or impossible clock chronology is unavailable, never scheduled fallback',()=>{
  const shift={date:'2026-12-20',start_time:'22:00',end_time:'06:00',status:'Completed'};
  const now=Date.parse('2026-12-23T00:00:00Z');
  for(const clock_out of ['bad',' ',0,false,{},'2026-12-21','2026-12-21T07:00:00','2026-02-30T12:00:00Z','2026-12-21T24:00:00Z','2026-12-21T06:00:00+15:00','2026-12-20T10:00:00Z','2026-12-23T00:00:00Z']){
    assertEquals(shiftNoteTiming({...shift,clock_out},now).state,'unavailable');
  }
  const actual='2026-12-21T06:00:00+10:00';
  assertEquals(shiftNoteTiming({...shift,clock_out:actual,clock_in:'invalid'},now).state,'unavailable');
  assertEquals(shiftNoteTiming({...shift,clock_out:actual,clock_in:'2026-12-21T07:00:00+10:00'},now).state,'unavailable');
  assertEquals(shiftNoteTiming({...shift,clock_out:actual},Date.parse(actual)-1).state,'unavailable');
  for(const clock_out of [null,undefined,'']) assertEquals(shiftEndEvidence({...shift,clock_out})?.basis,'scheduled');
  for(const badNow of [NaN,Infinity,-Infinity])assertEquals(shiftNoteTiming(shift,badNow).state,'unavailable');
  assertEquals(strictClockInstant('2028-02-29T10:00:00.123Z'),Date.parse('2028-02-29T10:00:00.123Z'));
  assertEquals(shiftNoteTiming({...shift,status:'Cancelled'},now).state,'not-applicable');
});
Deno.test('reminder identities refuse conflicting scope and ambiguous or invalid active membership',()=>{
  const member={id:'m',tenant_id:'biz',user_id:'u',status:'Active',starts_on:'2026-12-01',ends_on:'2026-12-22'};
  const today='2026-12-22';
  assertEquals(verifiedReminderMembership([member],'u','biz',today),true);
  for(const members of [[member,{...member,id:'m2'}],[{...member,starts_on:'2026-02-30'}],[{...member,ends_on:'2026-12-21'}],[{...member,starts_on:' '}]]){
    assertEquals(verifiedReminderMembership(members,'u','biz',today),false);
  }
  assertEquals(exactTenantIdentity({tenant_id:'biz',data:{tenant_id:'other'}},'biz'),false);
  assertEquals(reminderOrganisation({tenant_id:'biz',organisation_id:'org',data:{organisation_id:'other'}}),undefined);
  assertEquals(reminderOrganisation({tenant_id:'biz',data:{organisation_id:'org'}}),'org');
});
Deno.test('contradictory completed future shift and invalid supplied identity fields require review',()=>{
 const s={date:'2026-12-20',start_time:'22:00',end_time:'06:00',status:'Completed'};
 assertEquals(shiftNoteTiming(s,Date.parse('2026-12-20T17:00:00Z')).state,'unavailable');
 for(const value of [false,0,' ',{}]){
  assertEquals(exactTenantIdentity({tenant_id:value,data:{tenant_id:'biz'}},'biz'),false);
  assertEquals(reminderOrganisation({organisation_id:value,data:{organisation_id:'org'}}),undefined);
 }
});

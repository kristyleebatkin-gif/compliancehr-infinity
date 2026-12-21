import {assertEquals} from 'jsr:@std/assert';
import {shiftNoteStage,shiftBelongsTo,exactEmail,localTime,taskDueStatus,uniqueProfile} from '../../base44/shared/personalReminders.ts';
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

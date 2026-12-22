import {assertEquals} from 'jsr:@std/assert';
import {approvedRecipients,profileRecipient,reminderSweep} from '../../base44/shared/inAppReminderSweep.ts';
const tenant='test-business';
const user={id:'worker1',tenant_id:tenant,organisation_id:'test-org',email:'worker@example.test',role:'Employee',account_status:'Active',access_approved:true};
const member={id:'member1',tenant_id:tenant,user_id:user.id,status:'Active'};
Deno.test('scheduled recipients require approved accounts, unique email and active membership',()=>{
 const valid=approvedRecipients([user],[member],tenant,'2026-12-21');
 assertEquals(valid.length,1);
 assertEquals(approvedRecipients([user,{...user,id:'duplicate'}],[member],tenant,'2026-12-21').length,0);
 assertEquals(approvedRecipients([{...user,access_approved:false}],[member],tenant,'2026-12-21').length,0);
 assertEquals(approvedRecipients([user],[{...member,tenant_id:'wrong'}],tenant,'2026-12-21').length,0);
 assertEquals(profileRecipient({id:'p',full_name:'Worker',email:user.email,status:'Active'},[{id:'p',email:user.email}],valid,'employee')?.id,user.id);
 assertEquals(profileRecipient({id:'p',full_name:'Worker',email:user.email,status:'Active'},[{email:user.email},{email:user.email}],valid,'employee'),null);
});
Deno.test('task sweep dry run never writes; real mock run creates only the exact eligible notification and deduplicates',async()=>{
 const records:any={User:[user],TenantMembership:[member],TodoTask:[{id:'t',tenant_id:tenant,assigned_email:user.email,title:'Test task',due_date:'2026-12-20',status:'Open'}],Notification:[]};
 const entities=new Proxy({}, {get(_,name:string){return {filter:async(q:any)=>records[name].filter((r:any)=>Object.entries(q).every(([key,v]:any)=>typeof v==='object'?v.$lte!==undefined?r[key]<=v.$lte:true:r[key]===v)),create:async(row:any)=>{const saved={...row,id:'n'+(records[name].length+1),tenant_id:tenant};records[name].push(saved);return saved;}};}});
 const base={businessId:tenant,asServiceRole:{entities}};
 const now=Date.parse('2026-12-21T00:00:00Z');
 assertEquals((await reminderSweep(base,'overdue-task',true,now)).eligible,1);
 assertEquals(records.Notification.length,0);
 assertEquals((await reminderSweep(base,'overdue-task',false,now)).created,1);
 assertEquals(records.Notification[0].recipient_id,user.id);
 assertEquals((await reminderSweep(base,'task-expiry',false,now)).existing,1);
 assertEquals(records.Notification.length,1);
});

const manager={...user,id:'manager1',email:'manager@example.test',role:'Team Leader'};
const shift={id:'shift-a',tenant_id:tenant,date:'2026-12-20',start_time:'22:00',end_time:'06:00',status:'Completed',clock_in:'2026-12-20T12:00:00Z',clock_out:'2026-12-20T20:00:00Z',staff_profile_id:'staff-a',participant_id:'person-a',employee_name:'Worker',participant_name:'Participant'};
const finish=Date.parse(shift.clock_out);
const fixture=()=>{
 const records:any={
  User:[{...user},{...manager}],
  TenantMembership:[{...member},{...member,id:'manager-member',user_id:manager.id}],
  StaffProfile:[{id:'staff-a',tenant_id:tenant,full_name:'Worker',email:user.email,status:'Active'}],
  ParticipantProfile:[{id:'person-a',tenant_id:tenant,full_name:'Participant',status:'Active',admin_approved:true}],
  Shift:[{...shift}],BusinessDetails:[{id:'business',tenant_id:tenant,shift_note_reminder_manager_ids:[manager.id]}],
  ServiceEvidenceLink:[],ShiftNote:[],CommunicationEntry:[],Notification:[]
 };
 let behavior='normal',writes=0;
 const entities=new Proxy({}, {get(_,name:string){return {
  filter:async(q:any,_sort:any,limit:number,offset=0)=>{
   if(name==='Notification'&&behavior==='read-fail')throw new Error('mock read failure');
   return records[name].filter((r:any)=>Object.entries(q).every(([key,v]:any)=>{
    if(v&&typeof v==='object')return Object.entries(v).every(([op,x]:any)=>op==='$gte'?r[key]>=x:op==='$lte'?r[key]<=x:op==='$in'?x.includes(r[key]):false);
    return r[key]===v;
   })).slice(offset,offset+limit);
  },
  create:async(row:any)=>{
   writes++;
   const saved={...row,id:'notification-'+writes};
   if(behavior==='no-persist')return saved;
   if(behavior==='changed-message'){records[name].push({...saved,message:saved.message+' changed'});return saved;}
   records[name].push(saved);
   if(behavior==='lost')throw new Error('mock lost response');
   if(behavior==='wrong-receipt')return {...saved,organisation_id:'wrong'};
   if(behavior==='duplicate')records[name].push({...saved,id:'duplicate'});
   return saved;
  }
 };}});
 return {records,mode:(value:string)=>{behavior=value;},writes:()=>writes,run:(now:number,dry=false)=>reminderSweep({businessId:tenant,asServiceRole:{entities}},'shift-note',dry,now)};
};
Deno.test('shift-note dry run, exact thresholds, configured manager and stage-based sequential dedupe',async()=>{
 const f=fixture();
 assertEquals((await f.run(finish+15*60000-1)).eligible,0);
 assertEquals((await f.run(finish+15*60000,true)).eligible,1);
 assertEquals(f.writes(),0);
 assertEquals((await f.run(finish+15*60000)).created,1);
 assertEquals(f.records.Notification[0].recipient_id,user.id);
 assertEquals(f.records.Notification[0].organisation_id,user.organisation_id);
 assertEquals(f.records.Notification[0].message.includes('actual clock-out'),true);
 f.records.Shift[0].start_time='22:15';
 assertEquals((await f.run(finish+16*60000)).existing,1);
 assertEquals((await f.run(finish+24*3600000)).created,2);
 assertEquals((await f.run(finish+48*3600000)).created,2);
 assertEquals(f.records.Notification.filter((r:any)=>r.recipient_id===manager.id).length,2);
 assertEquals((await f.run(finish+48*3600000)).existing,2);
 assertEquals(f.writes(),5);
});
Deno.test('late sweep creates current stage only, not a fabricated delivery history',async()=>{
 const f=fixture();
 const result=await f.run(finish+48*3600000);
 assertEquals(result.created,2);
 assertEquals(f.records.Notification.every((r:any)=>r.message.includes('48 hours')),true);
});
Deno.test('unavailable timing, stale membership, missing organisation and ambiguous escalation fail closed',async()=>{
 const f=fixture();
 f.records.Shift[0].clock_out='invalid';
 const broken=await f.run(finish+24*3600000);
 assertEquals(broken.timing_unavailable,1);assertEquals(broken.ok,false);assertEquals(f.writes(),0);
 f.records.Shift[0].clock_out=shift.clock_out;
 f.records.BusinessDetails[0].shift_note_reminder_manager_ids=[manager.id,'unknown'];
 const config=await f.run(finish+24*3600000);
 assertEquals(config.configuration_issues,1);assertEquals(config.created,1);assertEquals(config.ok,false);
 assertEquals(f.records.Notification[0].recipient_id,user.id);
 f.records.User[0].organisation_id=undefined;
 f.records.TenantMembership[1].ends_on='2026-12-20';
 const revoked=await f.run(finish+48*3600000);
 assertEquals(revoked.eligible,0);assertEquals(revoked.ok,false);
});
Deno.test('notification uncertain writes, duplicates and pre-read failures are not success',async()=>{
 for(const behavior of ['lost','no-persist','wrong-receipt','changed-message','duplicate','read-fail']){
  const f=fixture();f.mode(behavior);
  const result=await f.run(finish+15*60000);
  assertEquals(result.ok,false);assertEquals(result.created,0);
  if(behavior==='duplicate')assertEquals(result.duplicates,1);
  else if(behavior==='read-fail'){assertEquals(result.failed,1);assertEquals(f.writes(),0);}
  else assertEquals(result.unconfirmed,1);
  if(behavior==='lost'){f.mode('normal');assertEquals((await f.run(finish+15*60000)).existing,1);assertEquals(f.writes(),1);}
 }
});
Deno.test('30-day scheduled-date scan does not assert older shifts were assessed',async()=>{
 const f=fixture();
 const result=await f.run(finish+40*24*3600000);
 assertEquals(result.eligible,0);assertEquals(result.scan_window?.description.includes('older shifts not assessed'),true);
});
Deno.test('only exact active unchanged evidence association suppresses shift note reminder',async()=>{
 const {evidenceHash,shiftEvidenceSnapshot,noteEvidenceSnapshot}=await import('../../base44/shared/serviceEvidence.ts');
 const f=fixture();
 const note={id:'note-a',tenant_id:tenant,note_entity:'ShiftNote',participant_name:'Participant',staff_name:'Worker',date:shift.date,what_happened:'Synthetic service note',lifecycle_status:'Approved'};
 f.records.ShiftNote.push(note);
 f.records.ServiceEvidenceLink.push({id:'link-a',tenant_id:tenant,shift_id:shift.id,worker_id:shift.staff_profile_id,participant_id:shift.participant_id,actor_id:manager.id,reason:'Synthetic reviewed association',recorded_at:'2026-12-21T00:00:00Z',action:'Link',note_entity:'ShiftNote',note_id:note.id,shift_hash:await evidenceHash(shiftEvidenceSnapshot(shift)),note_hash:await evidenceHash(noteEvidenceSnapshot(note))});
 assertEquals((await f.run(finish+24*3600000,true)).eligible,0);
 f.records.ServiceEvidenceLink[0].participant_id='wrong';
 assertEquals((await f.run(finish+24*3600000,true)).eligible,2);
 f.records.ServiceEvidenceLink[0].participant_id=shift.participant_id;
 note.what_happened='changed';
 assertEquals((await f.run(finish+24*3600000,true)).eligible,2);
});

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

import {assertEquals} from 'jsr:@std/assert';
import {reminderSweep,sweepHttpStatus} from '../../base44/shared/inAppReminderSweep.ts';
// Live accounts carry no organisation of their own; the verified membership does.
const tenant='biz';
const person=(id:string,role:string)=>({id,tenant_id:tenant,email:id+'@example.test',role,account_status:'Active',access_approved:true});
const membership=(user_id:string,extra={})=>({id:'m-'+user_id,tenant_id:tenant,organisation_id:'org-1',user_id,status:'Active',...extra});
const setup=(users:any[],members:any[],tasks:any[])=>{
 const records:any={User:users,TenantMembership:members,TodoTask:tasks.map((t,i)=>({id:'t'+i,tenant_id:tenant,title:'Task '+i,due_date:'2026-12-20',status:'Open',...t})),Notification:[]};
 const entities=new Proxy({}, {get(_,name:string){return {filter:async(q:any)=>records[name].filter((r:any)=>Object.entries(q).every(([k,v]:any)=>v&&typeof v==='object'?r[k]<=v.$lte:r[k]===v)),create:async(row:any)=>{const s={...row,id:'n'+(records[name].length+1)};records[name].push(s);return s;}};}});
 return {records,run:()=>reminderSweep({businessId:tenant,asServiceRole:{entities}},'overdue-task',false,Date.parse('2026-12-21T00:00:00Z'))};
};
Deno.test('a person whose organisation is recorded only on their membership still gets the reminder',async()=>{
 const w=setup([person('sam','Employee')],[membership('sam')],[{assigned_email:'sam@example.test'}]);
 const r=await w.run();
 assertEquals([r.created,r.unmatched,r.ok],[1,0,true]);
 // Left blank like the account, so the recipient's own alert screens accept it.
 assertEquals(w.records.Notification[0].organisation_id,undefined);
});
Deno.test('no organisation anywhere is still refused rather than invented from the business',async()=>{
 const w=setup([person('sam','Employee')],[membership('sam',{organisation_id:undefined})],[{assigned_email:'sam@example.test'}]);
 const r=await w.run();
 assertEquals([r.created,r.unmatched],[0,1]);
});
Deno.test('a task given to job titles reaches everyone approved in those roles, once each',async()=>{
 const w=setup([person('a','Provider Administrator'),person('b','Provider Administrator'),person('c','Employee')],['a','b','c'].map(x=>membership(x)),[{assigned_to:'Compliance Manager, Provider Administrator'}]);
 const r=await w.run();
 assertEquals(r.created,2);
 assertEquals(w.records.Notification.map((n:any)=>n.recipient_id).sort(),['a','b']);
});
Deno.test('Compliance Manager falls back to Provider Administrators only when nobody holds that role',async()=>{
 const users=[person('a','Provider Administrator'),person('cm','Compliance Manager')];
 const w=setup(users,users.map(u=>membership(u.id)),[{assigned_to:'Compliance Manager'}]);
 await w.run();
 assertEquals(w.records.Notification.map((n:any)=>n.recipient_id),['cm']);
});
Deno.test('personal names are never guessed',async()=>{
 const w=setup([{...person('a','Employee'),full_name:'Alex Smith'}],[membership('a')],[{assigned_to:'Alex Smith'}]);
 const r=await w.run();
 assertEquals([r.created,r.unmatched],[0,1]);
});
Deno.test('one unassigned task does not make the whole job fail, but a failed write does',()=>{
 assertEquals(sweepHttpStatus({failed:0,unconfirmed:0,duplicates:0,unmatched:3}),200);
 assertEquals(sweepHttpStatus({failed:1,unconfirmed:0,duplicates:0,unmatched:0}),409);
 assertEquals(sweepHttpStatus({failed:0,unconfirmed:1,duplicates:0,unmatched:0}),409);
});

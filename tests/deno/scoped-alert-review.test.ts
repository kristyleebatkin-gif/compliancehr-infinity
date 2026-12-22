import {assertEquals,assertRejects} from 'jsr:@std/assert';
import {scopedAlertContext} from '../../base44/shared/scopedAlertContext.ts';
import {calculateStaffRisk,computeStaffRiskScores} from '../../base44/shared/staffRiskScore.ts';
import {taskAlertPlan,taskEmails} from '../../base44/shared/taskWorkflowAlerts.ts';
const tenant='biz';
const now=Date.parse('2026-12-22T00:00:00Z');
const admin={id:'a',tenant_id:tenant,email:'admin@example.test',role:'admin',account_status:'Active',access_approved:true};
const worker={...admin,id:'w',email:'worker@example.test',role:'Employee'};
const member=(u:any)=>({id:'m'+u.id,tenant_id:tenant,user_id:u.id,status:'Active'});
const makeBase=(records:any,me:any=admin)=>{
 const entities=new Proxy({}, {get(_,name:string){return {filter:async(q:any)=>records[name].filter((r:any)=>Object.entries(q).every(([k,v]:any)=>v?.$in?v.$in.includes(r[k]):r[k]===v)),create:async(r:any)=>{const saved={...r,id:'n'+(records[name].length+1),tenant_id:tenant};records[name].push(saved);return saved;}}}});
 return {businessId:tenant,auth:{me:async()=>me},asServiceRole:{entities}};
};
Deno.test('alert context denies unapproved caller, wrong tenant and missing membership',async()=>{
 const records={User:[admin,worker],TenantMembership:[member(admin),member(worker)],Notification:[]};
 assertEquals(await scopedAlertContext(makeBase(records,{...admin,access_approved:false}),['admin'],now),null);
 assertEquals(await scopedAlertContext(makeBase(records,{...admin,tenant_id:'other'}),['admin'],now),null);
 assertEquals(await scopedAlertContext(makeBase({...records,TenantMembership:[member(worker)]}),['admin'],now),null);
 assertEquals(await scopedAlertContext(makeBase(records,worker),['admin'],now),null);
});
Deno.test('recipient alerts deduplicate per recipient and reject arbitrary addresses',async()=>{
 const records={User:[admin,worker],TenantMembership:[member(admin),member(worker)],Notification:[] as any[]};
 const c=await scopedAlertContext(makeBase(records),['admin'],now);
 const msg={recipient_id:worker.id,recipient:worker.email,linked_entity_type:'TodoTask',linked_entity_id:'t',message:'Task assigned',action_url:'/tasks'};
 assertEquals(await c!.notify(msg),true);assertEquals(await c!.notify(msg),false);
 await assertRejects(()=>c!.notify({...msg,recipient:'outsider@example.test'}));
 assertEquals(records.Notification.length,1);
 assertEquals(await c!.notify({...msg,recipient_id:admin.id,recipient:admin.email}),true);
 assertEquals(records.Notification.length,2);
});
Deno.test('staff risk score uses exact account links, never same-name records or invalid dates',()=>{
 const staff={id:'person',email:worker.email,full_name:'Same Name'};
 const tasks=[{assigned_to:staff.full_name,status:'Open',due_date:'2026-12-01'}, {assigned_email:worker.email,status:'Open',due_date:'2026-12-01'}, {assigned_email:worker.email,status:'Open',due_date:'2026-02-31'},{assigned_email:worker.email,status:'Open',archived:true,due_date:'2026-12-01'}];
 const docs=[{employee_id:staff.id,expiry_date:'2026-12-01'},{employee_id:'other',expiry_date:'2026-12-01'}];
 const certs=[{staff_name:staff.full_name,staff_id:'other',expiry_date:'2026-12-01'},{staff_id:staff.id,expiry_date:'2026-12-30'},{staff_id:staff.id,expiry_date:'2026-12-01',status:'Revoked'}];
 const score=calculateStaffRisk(staff,tasks,docs,certs,'2026-12-22','2027-01-21');
 assertEquals([score.overdue_tasks,score.expired_docs,score.expired_certs,score.soon_certs,score.score],[1,1,0,1,70]);
});
Deno.test('the staff sweep does not score ambiguous email identities',async()=>{
 const s={id:'s1',tenant_id:tenant,email:worker.email,full_name:'Same',status:'Active'};
 const records={TodoTask:[],EmployeeDocument:[],Certificate:[],StaffProfile:[s,{...s,id:'s2'}]};
 assertEquals(await computeStaffRiskScores(makeBase(records).asServiceRole,tenant,now),[]);
});
Deno.test('task event planning normalizes exact assignments and detects reassignment',()=>{
 assertEquals(taskEmails({assigned_email:'A@EXAMPLE.TEST',responsible_emails:'not-an-array'}),['a@example.test']);
 assertEquals(taskAlertPlan({assigned_email:worker.email,status:'Open'},{action:'event',previous:{assigned_email:admin.email,status:'Open'}})?.label,'Task assigned');
 assertEquals(taskAlertPlan({assigned_email:worker.email,status:'Pending Approval'},{action:'event',previous:{assigned_email:worker.email,status:'Open'}})?.review,true);
});

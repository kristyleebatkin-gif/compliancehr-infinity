import test from 'node:test';
import assert from 'node:assert/strict';
import {staffGoalActor,selectedStaffId,readStaffGoalDirectory,readStaffGoalRows,saveStaffGoal,staffGoalDraft} from '../src/lib/staffGoalSafety.js';

const actor={id:'actor-a',tenant_id:'tenant-a',email:'a@example.invalid',role:'Support Worker',account_status:'Active',access_approved:true,personal_staff_profile_id:'employee-a'};
const employee={id:'employee-a',tenant_id:'tenant-a',email:actor.email,full_name:'Synthetic Employee',status:'Active'};
const draft={goal:'Learn recordkeeping',progress:20,status:'In Progress',category:'Training',target_date:'2027-01-15',support_needed:'Mentor'};
const goal={...draft,id:'goal-a',tenant_id:'tenant-a',staff_id:employee.id,staff_name:employee.full_name,staff_email:employee.email,updated_date:'2026-12-01T00:00:00Z'};
const page=items=>({items,has_more:false});
function fixture(user=actor){
 let active=user,profile={...employee},row={...goal},rows=null,receipt=true;
 const calls=[];
 const client={auth:{me:async()=>active},entities:{
  StaffProfile:{get:async id=>{calls.push(['profile',id]);return profile;},filter:async q=>{calls.push(['directory',q]);return page([profile]);}},
  StaffGoal:{get:async id=>{calls.push(['get',id]);return row;},filter:async(q,o)=>{calls.push(['list',q,o]);return page(rows||[row]);},
   create:async values=>{calls.push(['create',values]);if(receipt)row={id:'new-goal',...values};return {id:'new-goal'};},
   update:async(id,values)=>{calls.push(['update',id,values]);if(receipt)row={...row,...values};return {id};}}
 }};
 const scope=staffGoalActor(user),current=()=>staffGoalActor(active);
 return {client,scope,current,calls,changeActor:v=>{active=v;},changeProfile:v=>{profile=v;},changeRow:v=>{row=v;},changeRows:v=>{rows=v;},noReceipt:()=>{receipt=false;}};
}
test('approved stable staff link, tenant and raw role required; no profile inference from email',()=>{
 assert.equal(staffGoalActor({...actor,personal_staff_profile_id:null}),null);
 assert.equal(staffGoalActor({...actor,data:{personal_staff_profile_id:'other'}}),null);
 assert.equal(staffGoalActor({...actor,role:'Participant'}),null);
 assert.equal(staffGoalActor({...actor,access_approved:false}),null);
 const scope=staffGoalActor(actor);
 assert.equal(selectedStaffId(scope),employee.id);
 assert.equal(selectedStaffId(scope,{...employee,id:'other'}),null);
 assert.equal(selectedStaffId(scope,{...employee,tenant_id:'other'}),null);
});
test('staff goal list binds verified ID, email and tenant; mismatched returned owner fails',async()=>{
 const f=fixture();
 assert.equal((await readStaffGoalRows(f.client,f.scope,f.current,employee.id)).items.length,1);
 assert.deepEqual(f.calls.find(c=>c[0]==='list')[1],{tenant_id:'tenant-a',staff_id:'employee-a',staff_email:actor.email});
 for(const mismatch of [{staff_id:'other'},{staff_email:'other@example.invalid'},{tenant_id:'other'}]){
  f.changeRows([{...goal,...mismatch}]);
  await assert.rejects(readStaffGoalRows(f.client,f.scope,f.current,employee.id));
 }
});
test('manager directory is explicitly tenant scoped; self or foreign profile fails',async()=>{
 const self=fixture();
 await assert.rejects(readStaffGoalDirectory(self.client,self.scope,self.current));assert.equal(self.calls.length,0);
 const f=fixture({...actor,role:'Human Resources Manager',personal_staff_profile_id:null});
 assert.equal((await readStaffGoalDirectory(f.client,f.scope,f.current)).items[0].id,employee.id);
 f.changeProfile({...employee,tenant_id:'other'});
 await assert.rejects(readStaffGoalDirectory(f.client,f.scope,f.current));
});
test('goal create exact stored identity and verified receipt; false or lost receipt not success',async()=>{
 const f=fixture();
 const saved=await saveStaffGoal(f.client,f.scope,f.current,employee,null,draft);
 assert.equal(saved.id,'new-goal');assert.equal(saved.staff_id,employee.id);
 assert.equal(f.calls.filter(c=>c[0]==='create').length,1);
 const bad=fixture();bad.noReceipt();
 await assert.rejects(saveStaffGoal(bad.client,bad.scope,bad.current,employee,null,draft));
 assert.equal(bad.calls.filter(c=>c[0]==='create').length,1);
});
test('edit preflight rejects stale draft, different owner and inactive profile before write',async()=>{
 for(const variant of ['stale','owner','inactive']){
  const f=fixture();
  if(variant==='stale')f.changeRow({...goal,updated_date:'2026-12-02T00:00:00Z'});
  if(variant==='owner')f.changeRow({...goal,staff_id:'other'});
  if(variant==='inactive')f.changeProfile({...employee,status:'Inactive'});
  await assert.rejects(saveStaffGoal(f.client,f.scope,f.current,employee,goal,{...draft,progress:40}));
  assert.equal(f.calls.filter(c=>c[0]==='update').length,0);
 }
});
test('explicit edit writes once without reassigning identity and confirms exact progress',async()=>{
 const f=fixture();
 const value=await saveStaffGoal(f.client,f.scope,f.current,employee,goal,{...draft,progress:100});
 assert.equal(value.progress,100);assert.equal(value.status,'Achieved');
 const writes=f.calls.filter(c=>c[0]==='update');assert.equal(writes.length,1);
 assert.equal(Object.hasOwn(writes[0][2],'staff_id'),false);
});
test('changed auth or unmounted scope stops reads and writes',async()=>{
 const f=fixture();f.changeActor({...actor,tenant_id:'other'});
 await assert.rejects(saveStaffGoal(f.client,f.scope,f.current,employee,null,draft));
 assert.equal(f.calls.length,0);
 const g=fixture();await assert.rejects(readStaffGoalRows(g.client,g.scope,()=>null,employee.id));assert.equal(g.calls.length,0);
});
test('invalid progress and dates rejected rather than silently coerced',()=>{
 for(const changes of [{progress:''},{progress:101},{progress:'bad'},{target_date:'2027-02-30'},{status:'Unknown'}])assert.throws(()=>staffGoalDraft({...draft,...changes}));
 assert.equal(staffGoalDraft({...draft,status:'Achieved'}).progress,100);
});

test('linked Compliance Administrator can view own goal only; management unlinked sentinel permits explicit staff selection',async()=>{
 const f=fixture({...actor,role:'Compliance Administrator'});
 assert.equal(f.scope.manager,false);
 assert.equal((await readStaffGoalRows(f.client,f.scope,f.current,employee.id)).items.length,1);
 await assert.rejects(readStaffGoalRows(f.client,f.scope,f.current,'other'));
 const manager=staffGoalActor({...actor,role:'Human Resources Manager',personal_staff_profile_id:'__unlinked__'});
 assert.equal(manager.manager,true);assert.equal(manager.ownId,null);
 assert.equal(staffGoalActor({...actor,personal_staff_profile_id:'__unlinked__'}),null);
 assert.equal(staffGoalActor({...actor,role:'Human Resources Manager',data:{personal_staff_profile_id:'other'}}),null);
});
test('manager directory retains valid exact-tenant profiles when another has incomplete metadata, rejects foreign page',async()=>{
 const f=fixture({...actor,role:'Human Resources Manager'});
 const incomplete={...employee,id:'employee-b',email:''};
 f.client.entities.StaffProfile.filter=async()=>page([employee,incomplete]);
 const result=await readStaffGoalDirectory(f.client,f.scope,f.current);
 assert.equal(result.unavailable,1);assert.deepEqual(result.items,[employee]);
 f.client.entities.StaffProfile.filter=async()=>page([employee,{...incomplete,tenant_id:'other'}]);
 await assert.rejects(readStaffGoalDirectory(f.client,f.scope,f.current));
 f.client.entities.StaffProfile.filter=async()=>({items:[employee],has_more:true,next_cursor:'repeat'});
 await assert.rejects(readStaffGoalDirectory(f.client,f.scope,f.current,'repeat'));
});

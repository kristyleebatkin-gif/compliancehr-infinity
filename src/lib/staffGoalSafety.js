import { actorScope, validId, validatePage, UNCONFIRMED_WRITE } from './workflowUiReceipts.js';
import { confirmScopedCreate, readScopedRecord } from './shiftNoteReviewActions.js';

const MANAGERS=['admin','Provider Administrator','Management','Administration','Human Resources Manager'];
const STAFF=['user','Employee','Support Worker','Team Leader','Compliance Manager','Compliance Administrator','Finance & Accounts Officer','Rostering Coordinator','Quality & Improvement Manager','CRM & Marketing Officer','Intake Officer'];
const STATES=['Active','On Leave','Inactive'];
const GOAL_STATES=['In Progress','Achieved','On Hold'];
const fail=()=>{throw new Error('Staff goal identity or record could not be confirmed.');};
const email=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const text=(v,max)=>typeof v==='string'&&v.length<=max;
const id=v=>validId(v)&&v!=='__unlinked__';
export function staffGoalActor(user){
 const actor=actorScope(user);
 const a=user?.personal_staff_profile_id,b=user?.data?.personal_staff_profile_id;
 if(!actor||!email(user.email)||(a&&b&&a!==b)||![...MANAGERS,...STAFF].includes(actor.role))return null;
 const manager=MANAGERS.includes(actor.role),linked=a||b||null,ownId=manager&&linked==='__unlinked__'?null:linked;
 if((ownId&&!id(ownId))||(!manager&&!ownId))return null;
 return {...actor,email:user.email,manager,ownId};
}
const same=(a,b)=>!!a&&!!b&&['id','tenantId','role','email','manager','ownId'].every(k=>a[k]===b[k]);
export function selectedStaffId(scope,profile){
 if(!scope)return null;
 if(profile){
  if(!id(profile.id)||profile.tenant_id!==scope.tenantId||(!scope.manager&&profile.id!==scope.ownId))return null;
  return profile.id;
 }
 return scope.manager?null:scope.ownId;
}
async function verify(client,scope,current){
 if(!same(scope,current()))fail();
 if(!same(scope,staffGoalActor(await client.auth.me()))||!same(scope,current()))fail();
}
function profileFields(row,scope){
 if(!id(row?.id)||row.tenant_id!==scope.tenantId||!email(row.email)||!text(row.full_name,300)||!row.full_name.trim()||!STATES.includes(row.status))fail();
 if(!scope.manager&&(row.id!==scope.ownId||row.email!==scope.email))fail();
 return {id:row.id,tenant_id:row.tenant_id,full_name:row.full_name,email:row.email,status:row.status};
}
export async function readStaffGoalDirectory(client,scope,current,cursor){
 if(!scope?.manager)fail();
 await verify(client,scope,current);
 const p=validatePage(await client.entities.StaffProfile.filter({tenant_id:scope.tenantId},{sort:'full_name',limit:50,fields:['id','tenant_id','full_name','email','status'],...(cursor?{cursor}:{})}));
 await verify(client,scope,current);
 if(p.items.length>50||(cursor&&p.has_more&&p.next_cursor===cursor)||p.items.some(row=>!id(row.id)||row.tenant_id!==scope.tenantId))fail();
 const items=[];
 for(const row of p.items){
  if(email(row.email)&&text(row.full_name,300)&&row.full_name.trim()&&STATES.includes(row.status))items.push(profileFields(row,scope));
 }
 return {...p,items,unavailable:p.items.length-items.length};
}
export async function readStaffGoalProfile(client,scope,current,staffId){
 if(!id(staffId)||(!scope?.manager&&staffId!==scope?.ownId))fail();
 await verify(client,scope,current);
 const row=await client.entities.StaffProfile.get(staffId);
 await verify(client,scope,current);
 if(row?.id!==staffId)fail();
 return profileFields(row,scope);
}
const ownerFields=p=>({staff_id:p.id,staff_name:p.full_name,staff_email:p.email});
const sameProfile=(a,b)=>['id','tenant_id','full_name','email','status'].every(k=>a?.[k]===b?.[k]);
const date=v=>v===''||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
const optional=['category','target_date','support_needed'];
const fields=['goal','progress','status',...optional];
function goalFields(row,scope,profile){
 if(!id(row?.id)||row.tenant_id!==scope.tenantId||row.staff_id!==profile.id||row.staff_email!==profile.email||!text(row.staff_name,300)||!text(row.goal,4000)||!row.goal.trim()||!Number.isFinite(row.progress)||row.progress<0||row.progress>100||!GOAL_STATES.includes(row.status)||optional.some(k=>!text(row[k]??'',4000))||!date(row.target_date??''))fail();
 return Object.fromEntries(['id','tenant_id','staff_id','staff_name','staff_email','updated_date',...fields].map(k=>[k,row[k]]));
}
export async function readStaffGoalRows(client,scope,current,staffId,cursor){
 const profile=await readStaffGoalProfile(client,scope,current,staffId);
 const p=validatePage(await client.entities.StaffGoal.filter({tenant_id:scope.tenantId,staff_id:profile.id,staff_email:profile.email},{sort:'-created_date',limit:50,...(cursor?{cursor}:{})}));
 if(p.items.length>50||(cursor&&p.has_more&&p.next_cursor===cursor)||!sameProfile(profile,await readStaffGoalProfile(client,scope,current,staffId)))fail();
 return {profile,items:p.items.map(row=>goalFields(row,scope,profile)),has_more:p.has_more,next_cursor:p.next_cursor};
}
export function staffGoalDraft(draft){
 const progress=typeof draft.progress==='number'||(typeof draft.progress==='string'&&draft.progress.trim()!=='')?Number(draft.progress):NaN;
 if(!text(draft.goal,4000)||!draft.goal.trim()||!Number.isFinite(progress)||progress<0||progress>100||!GOAL_STATES.includes(draft.status)||!text(draft.category,300)||!text(draft.support_needed,4000)||typeof draft.target_date!=='string'||!date(draft.target_date))throw new Error('Enter a valid goal, progress from 0 to 100, status and target date.');
 const normalized=draft.status==='Achieved'?100:progress;
 return {goal:draft.goal.trim(),category:draft.category.trim(),support_needed:draft.support_needed.trim(),target_date:draft.target_date,progress:normalized,status:normalized===100?'Achieved':draft.status};
}
export async function saveStaffGoal(client,scope,current,profile,record,draft){
 const values=staffGoalDraft(draft);
 if(!profile||!['Active','On Leave'].includes(profile.status))fail();
 const verifyScope=async()=>{if(!sameProfile(profile,await readStaffGoalProfile(client,scope,current,profile.id)))fail();};
 const dao=client.entities.StaffGoal,owner=ownerFields(profile);
 if(!record)return confirmScopedCreate({dao,scope,verifyScope,values:{...owner,...values}});
 goalFields(record,scope,profile);
 if(record.staff_name!==profile.full_name||typeof record.updated_date!=='string'||!Number.isFinite(Date.parse(record.updated_date)))fail();
 const before={...owner,...Object.fromEntries(fields.map(k=>[k,record[k]??''])),updated_date:record.updated_date};
 await readScopedRecord(dao,record.id,scope,verifyScope,before);
 await verifyScope();
 const receipt=await dao.update(record.id,values);
 if(receipt?.id!==record.id)throw new Error(UNCONFIRMED_WRITE);
 // No CAS guarantee; updated_date preflight catches observed stale drafts only.
 return readScopedRecord(dao,record.id,scope,verifyScope,{...owner,...values});
}

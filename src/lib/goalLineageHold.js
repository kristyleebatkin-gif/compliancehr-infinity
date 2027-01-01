import { actorScope, sameActor, validatePage } from './workflowUiReceipts.js';
import { participantDocumentContext, sameParticipantDocumentContext, verifyParticipantDocumentScope } from './participantDocumentScope.js';
import { participantVaultIdentity } from './documentFileHold.js';

export const GOAL_LINK_HOLD='Goal linking is unavailable until stable participant and source-record identity can be verified. Existing records are retained.';
const fail=()=>{throw new Error('Goal records or workspace could not be confirmed.');};
const legacyRoles=['admin','Provider Administrator','Compliance Manager','Administration','Team Leader'];
const canonicalManagers=['admin','Provider Administrator','Compliance Manager','Administration'];
export function legacyGoalScope(user){
 const actor=actorScope(user);
 return actor&&legacyRoles.includes(actor.role)&&typeof user.email==='string'&&user.email.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)?{...actor,email:user.email}:null;
}
const same=(a,b)=>sameActor(a,b)&&a.email===b.email;
export async function readLegacyGoalReview(client,scope,current){
 const verify=async()=>{
  if(!same(scope,current())||!same(scope,legacyGoalScope(await client.auth.me()))||!same(scope,current()))fail();
 };
 await verify();
 const page=validatePage(await client.entities.Goal.filter({tenant_id:scope.tenantId},{sort:'-created_date',limit:50}));
 if(page.items.length>50||(page.has_more&&!page.items.length)||page.items.some(row=>row.tenant_id!==scope.tenantId))fail();
 await verify();
 return {items:page.items.map(row=>({id:row.id,participant_name:typeof row.participant_name==='string'?row.participant_name:'Not recorded',goal:typeof row.goal==='string'?row.goal:'Not recorded',progress:typeof row.progress==='number'&&Number.isFinite(row.progress)?row.progress:null,status:typeof row.status==='string'?row.status:'Not recorded'})),partial:page.has_more};
}
export function participantProgressContext(user,profile){
 // This uses the existing exact profile and current raw-role checks, not a
 // name-based association. The stored participant_id itself is not provenance.
 const participant=participantVaultIdentity(user,profile);
 return participant?participantDocumentContext(user,participant,'ParticipantDocument'):null;
}
export async function readParticipantProgress(client,context,current){
 await verifyParticipantDocumentScope(client,context,current);
 const user=await client.auth.me();
 if(!sameActor(actorScope(user),context.actor)||user.email!==context.email||!sameParticipantDocumentContext(context,current()))fail();
 const page=validatePage(await client.entities.ParticipantGoalProgress.filter({tenant_id:context.actor.tenantId,participant_id:context.participantId},{sort:'-date',limit:50}));
 const allowed=(row,actor)=>canonicalManagers.includes(actor.role)||(actor.role==='Support Worker'&&Array.isArray(row.team_worker_ids)&&row.team_worker_ids.includes(actor.id))||(actor.role==='Participant'&&row.participant_user_id===actor.id)||(actor.role==='Auditor'&&row.audit_consent==='Audit consent received');
 if(!sameActor(actorScope(user),context.actor)||user.email!==context.email||page.items.length>50||(page.has_more&&!page.items.length)||page.items.some(row=>row.tenant_id!==context.actor.tenantId||row.participant_id!==context.participantId||!allowed(row,user)))fail();
 await verifyParticipantDocumentScope(client,context,current);
 const fresh=await client.auth.me();
 if(!sameActor(actorScope(fresh),context.actor)||fresh.email!==context.email||!sameParticipantDocumentContext(context,current())||page.items.some(row=>!allowed(row,fresh)))fail();
 return {items:page.items.map(row=>({id:row.id,goal:typeof row.goal==='string'?row.goal:'Not recorded',date:typeof row.date==='string'?row.date:'Not recorded',progress:typeof row.progress_pct==='number'&&Number.isFinite(row.progress_pct)?row.progress_pct:null,notes:typeof row.progress_towards_goal==='string'?row.progress_towards_goal:''})),partial:page.has_more};
}
// A pre-existing roster label may be kept only for the same existing shift and
// unchanged recorded participant. Never infer a new relationship from text.
export function rosterGoalLabel({editing,previousParticipant,previousGoal,participant,requestedGoal}){
 if(typeof requestedGoal!=='string')return {allowed:false};
 if(!requestedGoal)return {allowed:true,label:''};
 if(editing&&typeof previousGoal==='string'&&previousGoal===requestedGoal&&previousParticipant===participant)return {allowed:true,label:previousGoal};
 return {allowed:false};
}
export function noteGoalFree({goal,goal_id,participantId,employeeOwnOnly=false}={}){
 return (goal==null||goal==='')&&(goal_id==null||goal_id==='')&&(!employeeOwnOnly||participantId==null||participantId==='');
}

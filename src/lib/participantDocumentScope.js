import { actorScope, sameActor, validId, validatePage } from './workflowUiReceipts.js';

const fail=()=>{throw new Error('Participant document scope, access or page could not be confirmed.');};
const family={
 ParticipantDocument:['participant_id','document_type'],
 FormsLibraryDocument:['library','document_type'],
 ParticipantFormEntry:['participant_id','form_type'],
 FormSubmission:['participant_id','form_title'],
 IntakeDocument:['profile_id','document_type'],
};
const profileManagers=['admin','Provider Administrator','Management','Compliance Manager','Administration','Team Leader'];
const roleIn=(user,roles)=>roles.includes(user.role);
const ownLink=(user,key)=>{
 const top=user?.[key],nested=user?.data?.[key];
 return top&&nested&&top!==nested?null:top||nested||null;
};
const validEmail=v=>typeof v==='string'&&v.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export function participantDocumentContext(user,participant,entity,documentType='') {
 const actor=actorScope(user);
 if(!actor||!validEmail(user?.email)||!Object.hasOwn(family,entity)||!validId(participant?.id)||
    participant.tenant_id!==actor.tenantId||typeof documentType!=='string'||documentType.length>200||
    /[\x00-\x1f\x7f]/.test(documentType))return null;
 const [key,kind]=family[entity];
 return {actor,email:user.email,participantId:participant.id,entity,documentType,
   query:{tenant_id:actor.tenantId,[key]:key==='library'?'participant-'+participant.id:participant.id,...(documentType?{[kind]:documentType}:{})}};
}
export const sameParticipantDocumentContext=(a,b)=>!!a&&!!b&&sameActor(a.actor,b.actor)&&a.email===b.email&&a.participantId===b.participantId&&a.entity===b.entity&&a.documentType===b.documentType;
const exact=(row,query)=>Object.entries(query).every(([key,value])=>row?.[key]===value);
const profileAllowed=(u,p)=>roleIn(u,profileManagers)||
 (u.role==='Auditor'&&p.audit_consent==='Audit consent received')||
 (u.role==='Support Worker'&&p.admin_approved===true&&Array.isArray(p.support_team)&&p.support_team.includes(u.id))||
 (p.email===u.email&&ownLink(u,'personal_participant_profile_id')===p.id);
const participantLink=(u,id)=>ownLink(u,'personal_participant_profile_id')===id;
// Conservative source mirror of existing entity read rules, not a substitute for
// native RLS. Reject missing category/grant fields instead of guessing.
function rowAllowed(u,r,ctx){
 switch(ctx.entity){
  case 'ParticipantDocument':return roleIn(u,[...profileManagers,'Compliance Administrator','Human Resources Manager','Quality & Improvement Manager'])||
    (Array.isArray(r.team_worker_ids)&&r.team_worker_ids.includes(u.id))||r.participant_user_id===u.id||r.created_by_id===u.id||
    (u.role==='Auditor'&&r.audit_consent==='Audit consent received');
  case 'ParticipantFormEntry':return roleIn(u,profileManagers)||participantLink(u,ctx.participantId);
  case 'FormSubmission':{
    const ordinary=typeof r.category==='string'&&r.category.length>0&&!['Participant Intake','Employee Intake'].includes(r.category);
    return roleIn(u,['admin','Provider Administrator','Management'])||(r.status==='Draft'&&r.saved_by_user_id===u.id)||
      (r.created_by_id===u.id&&r.online_document===true)||(u.role==='Participant'&&participantLink(u,ctx.participantId))||
      (ordinary&&roleIn(u,['Compliance Manager','Administration','Support Worker']))||(ordinary&&u.role==='Auditor'&&r.audit_consent==='Audit consent received');
  }
  case 'IntakeDocument':return roleIn(u,['admin','Provider Administrator','Intake Officer','Administration','Human Resources Manager','Compliance Manager','Support Worker'])||r.created_by_id===u.id;
  case 'FormsLibraryDocument':return roleIn(u,[...profileManagers,'Human Resources Manager','Compliance Administrator','Quality & Improvement Manager','Intake Officer'])||
    (u.role==='Finance & Accounts Officer'&&['Invoice','Quote'].includes(r.document_type))||
    ownLink(u,'personal_participant_library')===r.library||ownLink(u,'personal_staff_library')===r.library;
  default:return false;
 }
}
async function verifyActor(client,ctx,current){
 if(!ctx||!sameParticipantDocumentContext(ctx,current()))fail();
 const user=await client.auth.me();
 if(!sameActor(ctx.actor,actorScope(user))||user.email!==ctx.email||!sameParticipantDocumentContext(ctx,current()))fail();
 return user;
}
async function verifyProfile(client,ctx,current){
 const u=await verifyActor(client,ctx,current);
 const page=validatePage(await client.entities.ParticipantProfile.filter({id:ctx.participantId,tenant_id:ctx.actor.tenantId},{limit:2}));
 if(page.has_more||page.items.length!==1||!exact(page.items[0],{id:ctx.participantId,tenant_id:ctx.actor.tenantId})||!profileAllowed(u,page.items[0]))fail();
 return await verifyActor(client,ctx,current);
}
async function validateRows(client,ctx,current,user,rows,query){
 if(rows.some(row=>!exact(row,query)||!rowAllowed(user,row,ctx)))fail();
 if(ctx.entity==='IntakeDocument'&&rows.length){
  const ids=[...new Set(rows.map(row=>row.intake_case_id))];
  if(ids.some(v=>!validId(v)))fail();
  const page=validatePage(await client.entities.IntakeCase.filter({id:{$in:ids},tenant_id:ctx.actor.tenantId,intake_type:'Participant',related_profile_id:ctx.participantId},{limit:ids.length+1}));
  if(page.has_more||page.items.length!==ids.length||page.items.some(row=>!ids.includes(row.id)||!exact(row,{tenant_id:ctx.actor.tenantId,intake_type:'Participant',related_profile_id:ctx.participantId})))fail();
 }
 await verifyActor(client,ctx,current);
}
export async function readParticipantDocumentPage({client,context,currentContext,cursor=null,previousIds=[],usedCursors=[]}){
 if((cursor!==null&&(typeof cursor!=='string'||!cursor||cursor.length>2048||usedCursors.includes(cursor)))||
    !Array.isArray(previousIds)||previousIds.some(v=>!validId(v))||new Set(previousIds).size!==previousIds.length||previousIds.length>=200||
    !Array.isArray(usedCursors)||usedCursors.length>=10||usedCursors.some(v=>typeof v!=='string'||!v||v.length>2048)||new Set(usedCursors).size!==usedCursors.length||(!cursor&&(previousIds.length||usedCursors.length)))fail();
 const user=await verifyProfile(client,context,currentContext);
 const page=validatePage(await client.entities[context.entity].filter(context.query,{sort:'-created_date',limit:20,...(cursor?{cursor}:{})}));
 if(page.items.length>20||previousIds.length+page.items.length>200||page.items.some(row=>previousIds.includes(row.id))||
    (page.has_more&&(!page.items.length||page.next_cursor.length>2048||page.next_cursor===cursor||usedCursors.includes(page.next_cursor))))fail();
 await validateRows(client,context,currentContext,user,page.items,context.query);
 // Verify participant scope again after the data and any linked case reads.
 const freshUser=await verifyProfile(client,context,currentContext);
 if(page.items.some(row=>!rowAllowed(freshUser,row,context)))fail();
 return {items:page.items,next:page.has_more?page.next_cursor:null};
}
export async function readParticipantDocumentForOpen({client,context,currentContext,id}){
 if(!validId(id))fail();
 const user=await verifyProfile(client,context,currentContext);
 const query={...context.query,id};
 const page=validatePage(await client.entities[context.entity].filter(query,{limit:2}));
 if(page.has_more||page.items.length!==1)fail();
 await validateRows(client,context,currentContext,user,page.items,query);
 const freshUser=await verifyProfile(client,context,currentContext);
 if(!rowAllowed(freshUser,page.items[0],context))fail();
 return page.items[0];
}
export async function verifyParticipantDocumentScope(client,context,currentContext){
 await verifyProfile(client,context,currentContext);
}

// Recheck the mounted viewer generation and current actor immediately before an
// export/print. No durable server authorization claim is made by this UI guard.
export async function verifyViewerAction(client, expected, isCurrent) {
 if(!expected?.actor||!expected.email||!isCurrent()||(expected.originalFileWithheld&&typeof expected.verifyScope!=='function'))fail();
 const check=async()=>{
  const user=await client.auth.me();
  if(!sameActor(expected.actor,actorScope(user))||user.email!==expected.email||!isCurrent())fail();
 };
 await check();
 if(expected.verifyScope)await expected.verifyScope();
 await check();
}

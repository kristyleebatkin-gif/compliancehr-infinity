import {actorScope,sameActor,validatePage} from './workflowUiReceipts.js';
import {canAccessNav} from './roleMatrix.js';

const sources={
 intakes:['IntakeCase','intake'],skills:['Checklist','checklists'],reviews:['ParticipantReview','review-due'],
 audits:['InternalAudit','compliance'],risks:['Risk','risks'],incidents:['Incident','incidents'],
 communications:['CommunicationEntry','communications'],serviceDelivery:['Shift','rostering'],
};
export const emptyEnterpriseTelemetry=()=>Object.fromEntries([...Object.keys(sources),'consents','goals'].map(key=>[key,null]));
const managerRoles=['admin','Provider Administrator','Management','Compliance Manager','Administration'];
export function intelligenceScope(user){
 const a=actorScope(user);
 return a&&managerRoles.includes(a.role)&&typeof user.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)?{...a,email:user.email}:null;
}
const same=(a,b)=>sameActor(a,b)&&a.email===b.email;
const observedRows=async(client,entity,tenant)=>{
 try{
  const page=validatePage(await client.entities[entity].filter({tenant_id:tenant},{limit:50,fields:['id','tenant_id']}));
  if(page.items.length>50||page.items.some(row=>row.tenant_id!==tenant))return null;
  // Empty might come from a filtered/cache-retried page. Do not imply zero
  // records in the tenant. Positive values are bounded observed rows only.
  return page.items.length||null;
 }catch{return null;}
};
export async function readEnterpriseTelemetry(client,scope,current){
 const output=emptyEnterpriseTelemetry();
 const verify=async()=>same(scope,current())&&same(scope,intelligenceScope(await client.auth.me()))&&same(scope,current());
 if(!await verify())return output;
 const entries=Object.entries(sources).filter(([,v])=>canAccessNav(scope.role,v[1]));
 const result=await Promise.all(entries.map(async([key,[entity]])=>[key,await observedRows(client,entity,scope.tenantId)]));
 if(!await verify())return output;
 Object.assign(output,Object.fromEntries(result));
 // Scoped register observations only, not completeness, compliance, escalation,
 // consent, goal achievement, or due-date obligations.
 return output;
}
export function observedCount(value){return Number.isSafeInteger(value)&&value>0?String(value):'Not measured';}

import { actorScope, sameActor, validId, validatePage } from './workflowUiReceipts.js';
const fail = () => { throw new Error('Personal profile identity or saved values could not be confirmed.'); };
const allowed = {
 StaffProfile:['position','position_level','skills','phone','address','emergency_contact','emergency_contact_phone','car_rego','banking_details','superannuation_details','about_me'],
 ParticipantProfile:['support_type','ndis_number','plan_manager','support_coordinator','phone','address','emergency_contact','emergency_contact_phone','advocate_representative','routine','likes','dislikes','about_me'],
};
export function personalScope(user) {
 const scope=actorScope(user);
 return scope && typeof user.email==='string' && user.email.length<=320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email) ? {...scope,email:user.email} : null;
}
export const samePersonalScope=(a,b)=>sameActor(a,b) && a.email===b.email;
export async function verifyPersonalActor(client,scope,currentScope) {
 if(!samePersonalScope(scope,currentScope()))fail();
 const me=await client.auth.me();
 if(!samePersonalScope(scope,personalScope(me))||!samePersonalScope(scope,currentScope()))fail();
 return me;
}
async function readLinked(client,scope,currentScope,entity,id) {
 if(!Object.hasOwn(allowed,entity)||!validId(id))fail();
 await verifyPersonalActor(client,scope,currentScope);
 const page=validatePage(await client.entities[entity].filter({id,tenant_id:scope.tenantId,email:scope.email},{limit:2}));
 await verifyPersonalActor(client,scope,currentScope);
 if(page.has_more||page.items.length!==1)fail();
 const row=page.items[0];
 if(row.id!==id||row.tenant_id!==scope.tenantId||row.email!==scope.email)fail();
 return row;
}
async function resolveLinks(client,scope,currentScope,prepare) {
 await verifyPersonalActor(client,scope,currentScope);
 const links=await prepare();
 await verifyPersonalActor(client,scope,currentScope);
 if(!links||links.error||!['staffId','participantId'].every(k=>links[k]===null||validId(links[k])))fail();
 return links;
}
export async function readPersonalProfileBundle({client,scope,currentScope,prepare}) {
 const user=await verifyPersonalActor(client,scope,currentScope);
 const links=await resolveLinks(client,scope,currentScope,prepare);
 const participant=scope.role==='Participant';
 const primaryId=participant?links.participantId:links.staffId;
 const prof=primaryId?await readLinked(client,scope,currentScope,participant?'ParticipantProfile':'StaffProfile',primaryId):null;
 const pProf=!participant&&links.participantId?await readLinked(client,scope,currentScope,'ParticipantProfile',links.participantId):null;
 await verifyPersonalActor(client,scope,currentScope);
 return {user,prof,pProf};
}
// Client-side before/after receipt guard, NOT storage CAS or a durable transaction.
// Never write a blank to fields absent from the independently readable profile.
export async function savePersonalProfileFields({client,scope,currentScope,prepare,entity,record,draft,makeLog}) {
 let attempted=false;
 try {
  if(!Object.hasOwn(allowed,entity)||!record||!validId(record.id)||record.tenant_id!==scope?.tenantId||record.email!==scope.email||
     !draft||typeof draft!=='object'||Array.isArray(draft)||Object.keys(draft).some(k=>!allowed[entity].includes(k)))fail();
  if(entity==='StaffProfile'&&scope.role==='Participant')fail();
  if(entity==='ParticipantProfile'&&!['Participant','admin','Provider Administrator','Administration','Team Leader'].includes(scope.role))fail();
  const links=await resolveLinks(client,scope,currentScope,prepare);
  if(links[entity==='ParticipantProfile'?'participantId':'staffId']!==record.id)fail();
  const fresh=await readLinked(client,scope,currentScope,entity,record.id);
  const changed={};
  for(const [key,value] of Object.entries(draft)){
   if(typeof value!=='string'||value.length>10000)fail();
   if(value===(record[key]??''))continue;
   // Missing/hidden values cannot be overwritten, including payroll fields.
   if(!Object.hasOwn(record,key)||!Object.hasOwn(fresh,key)||fresh[key]!==record[key]||
     (record[key]!==null&&typeof record[key]!=='string'))fail();
   changed[key]=value;
  }
  const keys=Object.keys(changed);
  if(!keys.length)return {kind:'unchanged',record:fresh,keys};
  if(!Object.hasOwn(fresh,'change_log')||!Object.hasOwn(record,'change_log')||
    (fresh.change_log!==null&&typeof fresh.change_log!=='string')||fresh.change_log!==record.change_log)fail();
  const log=makeLog(keys);
  if(typeof log!=='string'||!log.trim()||log.length>1000)fail();
  const values={...changed,change_log:[fresh.change_log,log].filter(Boolean).join('\n')};
  await verifyPersonalActor(client,scope,currentScope);
  attempted=true;
  const response=await client.entities[entity].update(record.id,values);
  if(response?.id!==record.id)fail();
  const saved=await readLinked(client,scope,currentScope,entity,record.id);
  if(Object.entries(values).some(([key,value])=>saved[key]!==value))fail();
  return {kind:'confirmed',record:saved,keys};
 }catch{return {kind:attempted?'uncertain':'withheld',keys:[]};}
}

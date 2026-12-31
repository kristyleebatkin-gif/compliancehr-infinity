// STAGED adapter orchestration; not imported by any active endpoint.
// The caller must supply a separately verified transactional storage adapter and
// authorized provider adapter. Source tags and synthetic fixtures cannot prove them.
import {canonicalEmployeeEmailIntent,dispatchFingerprint,evaluateEmployeeCommunicationDispatch,classifyEmployeeCommunicationProviderOutcome} from './employeeCommunicationDispatchContract.ts';
type Intent=NonNullable<ReturnType<typeof canonicalEmployeeEmailIntent>>;
type Data=Record<string,unknown>;
type Prepared={intent:Intent;actorId:string;tenantId:string;emails:string[];fingerprint:string};
type Binding={actor_id:string;tenant_id:string;command_key:string;fingerprint:string;primary_id:string;reservation_id:string};
type Outcome='accepted'|'rejected'|'unknown';
type OutcomeRecord=Binding&{attempt_id:string;outcome:Outcome;receipt_id:string};
export type StagedDispatchAdapter={
  resolveAuthority(intent:Intent):Promise<unknown>;
  persistIntentAndReserve(input:Prepared):Promise<unknown>;
  independentRead(binding:Binding):Promise<unknown>;
  atomicallyConsume(binding:Binding):Promise<unknown>;
  independentConsumed(binding:Binding,attemptId:string):Promise<unknown>;
  send(intent:Intent,emails:string[],providerIdempotencyKey:string,attemptId:string):Promise<unknown>;
  recordOutcome(record:OutcomeRecord):Promise<unknown>;
  independentOutcome(binding:Binding,attemptId:string):Promise<unknown>;
};
const object=(v:unknown):v is Data=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const email=(v:unknown):v is string=>typeof v==='string'&&v.length<=320&&v===v.toLowerCase()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const no=(state:'withheld'|'reconciliation-required')=>({state,delivered:false as const,auto_retry:false as const});
const matches=(record:Data,binding:Binding)=>Object.entries(binding).every(([k,v])=>record[k]===v);
async function authority(intent:Intent,proof:unknown):Promise<{prepared:Prepared;proof:Data}|null>{
 if(!object(proof)||!object(proof.actor)||!Array.isArray(proof.recipients))return null;
 const a=proof.actor;
 if(a.source!=='authenticated-server'||a.active!==true||a.approved!==true||a.dispatch_grant_verified!==true||!id(a.id)||!id(a.tenant_id))return null;
 if(proof.recipients.length!==intent.recipient_ids.length||proof.recipients.some(r=>!object(r)||!id(r.id)||r.tenant_id!==a.tenant_id||r.active!==true||r.grant_verified!==true||r.source!=='server-recipient-resolution'||!email(r.email)))return null;
 const sorted=[...proof.recipients].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 if(sorted.some((r,i)=>r.id!==intent.recipient_ids[i]))return null;
 const emails=sorted.map(r=>String(r.email));
 const fingerprint=await dispatchFingerprint(intent,a.id,a.tenant_id,emails);
 return fingerprint?{prepared:{intent,actorId:a.id,tenantId:a.tenant_id,emails,fingerprint},proof}:null;
}
/** Persist intent/outbox atomically, verify independent read + current authority,
 * consume the reservation BEFORE a provider attempt. Undetermined outcomes are
 * permanently withheld for reconciliation; retry/replay is never automatic.
 * No claim of production transactionality, provider delivery, or availability.
 */
export async function runStagedEmployeeEmailCommand(request:unknown,adapter:StagedDispatchAdapter,clock:()=>number=Date.now){
 const intent=canonicalEmployeeEmailIntent(request);
 if(!intent)return no('withheld');
 let prepared:Prepared;
 try {
  const access=await authority(intent,await adapter.resolveAuthority(intent));
  if(!access)return no('withheld');
  prepared=access.prepared;
 }catch{return no('withheld');}
 const target={actor_id:prepared.actorId,tenant_id:prepared.tenantId,command_key:intent.command_key,fingerprint:prepared.fingerprint};
 try {
  const reserved=await adapter.persistIntentAndReserve(prepared);
  // A timeout or existing key may mean a previously committed intent. Never
  // repeat an existing reservation or infer payload equality from key lookup.
  if(!object(reserved)||reserved.source!=='transactional-intent-reservation'||reserved.state!=='created'||
    !Object.entries(target).every(([k,v])=>reserved[k]===v)||!id(reserved.primary_id)||!id(reserved.reservation_id))return no('reconciliation-required');
  const binding:Binding={...target,primary_id:reserved.primary_id,reservation_id:reserved.reservation_id};
  const persisted=await adapter.independentRead(binding);
  if(!object(persisted)||!object(persisted.primary)||!object(persisted.reservation)||
    persisted.primary.id!==binding.primary_id||persisted.reservation.id!==binding.reservation_id)return no('reconciliation-required');
  const fresh=await authority(intent,await adapter.resolveAuthority(intent));
  if(!fresh||fresh.prepared.fingerprint!==prepared.fingerprint)return no('reconciliation-required');
  const eligible=await evaluateEmployeeCommunicationDispatch(intent,{...fresh.proof,primary:persisted.primary,reservation:persisted.reservation},clock());
  if(!eligible.allowed||eligible.primary_id!==binding.primary_id||eligible.reservation_id!==binding.reservation_id)return no('reconciliation-required');
  // The storage adapter must enforce an atomic compare-and-consume, checking
  // lease expiry and scope/intent in the same transaction. A lost reply stays
  // consumed/unknown; it is NOT safe to issue another provider request.
  const consumed=await adapter.atomicallyConsume(binding);
  if(!object(consumed)||consumed.source!=='verified-atomic-consumption'||consumed.state!=='consumed'||
    !matches(consumed,binding)||!id(consumed.attempt_id))return no('reconciliation-required');
  const consumedRead=await adapter.independentConsumed(binding,consumed.attempt_id);
  if(!object(consumedRead)||consumedRead.source!=='independent-consumption-read'||consumedRead.state!=='consumed'||
    !matches(consumedRead,binding)||consumedRead.attempt_id!==consumed.attempt_id)return no('reconciliation-required');
  const finalAuthority=await authority(intent,await adapter.resolveAuthority(intent));
  if(!finalAuthority||finalAuthority.prepared.fingerprint!==prepared.fingerprint)return no('reconciliation-required');
  let provider:unknown;
  try {provider=await adapter.send(intent,prepared.emails,prepared.fingerprint,consumed.attempt_id);}
  catch {provider=null;}
  const classified=classifyEmployeeCommunicationProviderOutcome(provider);
  const outcome:Outcome=classified.state as Outcome;
  const receipt_id=outcome==='accepted'&&object(provider)&&id(provider.receipt_id)?provider.receipt_id:'';
  const record:OutcomeRecord={...binding,attempt_id:consumed.attempt_id,outcome,receipt_id};
  // A provider response or storage write echo is not an independently persisted
  // receipt. Failure here must not lead to a resend.
  await adapter.recordOutcome(record);
  const checked=await adapter.independentOutcome(binding,consumed.attempt_id);
  if(!object(checked)||checked.source!=='independent-outcome-read'||!matches(checked,binding)||
    checked.attempt_id!==record.attempt_id||checked.outcome!==record.outcome||checked.receipt_id!==record.receipt_id||outcome==='unknown')return no('reconciliation-required');
  return {state:outcome==='accepted'?'provider-accepted-recorded' as const:'provider-rejected-recorded' as const,delivered:false as const,auto_retry:false as const};
 }catch{return no('reconciliation-required');}
}

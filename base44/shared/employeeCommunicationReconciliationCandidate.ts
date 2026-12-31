// INACTIVE pure reconciliation evidence policy. No endpoint, provider/query,
// grant, storage writer, dispatch/retry or authority implied by source tags.
// A future adapter must authenticate server context and atomically append with
// exact history revision, immutable audit retention and independent readback.
import {canonicalEmployeeEmailIntent,dispatchFingerprint} from './employeeCommunicationDispatchContract.ts';
type Data=Record<string,unknown>;
type Binding={tenant_id:string;actor_id:string;command_key:string;fingerprint:string;primary_id:string;reservation_id:string};
type Original='absent'|'unknown';
type Outcome='accepted'|'rejected'|'unknown';
type Evidence=Binding&{attempt_id:string;review_id:string;reviewer_id:string;sequence:number;original_outcome:Original;provider_account_id:string;provider_key:string;lookup_id:string;evidence_ref:string;lookup_observed_at:number;reviewed_at:number;outcome:Outcome;receipt_id:string};
const flags={delivered:false as const,auto_retry:false as const,may_dispatch:false as const};
const held=()=>({state:'withheld' as const,...flags});
const uncertain=()=>({state:'reconciliation-required' as const,...flags});
const object=(v:unknown):v is Data=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const exact=(v:Data,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const stamp=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const fresh=(v:unknown,now:number):v is number=>stamp(v)&&v<=now&&now-v<=300000;
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const matches=(a:Data,b:Binding)=>Object.entries(b).every(([k,v])=>a[k]===v);
const EVIDENCE_KEYS=['tenant_id','actor_id','command_key','fingerprint','primary_id','reservation_id','attempt_id','review_id','reviewer_id','sequence','original_outcome','provider_account_id','provider_key','lookup_id','evidence_ref','lookup_observed_at','reviewed_at','outcome','receipt_id'];
const equalEvidence=(a:Data,b:Data)=>exact(a,EVIDENCE_KEYS)&&exact(b,EVIDENCE_KEYS)&&EVIDENCE_KEYS.every(k=>a[k]===b[k]);
function validEvidence(v:unknown,b:Binding,attempt:string,account:string,original:Original,now:number):v is Evidence{
 return object(v)&&exact(v,EVIDENCE_KEYS)&&matches(v,b)&&v.attempt_id===attempt&&id(v.review_id)&&id(v.reviewer_id)&&v.reviewer_id!==b.actor_id&&
  typeof v.sequence==='number'&&Number.isSafeInteger(v.sequence)&&v.sequence>=1&&v.original_outcome===original&&v.provider_account_id===account&&v.provider_key===b.fingerprint&&
  id(v.lookup_id)&&id(v.evidence_ref)&&stamp(v.lookup_observed_at)&&stamp(v.reviewed_at)&&v.lookup_observed_at<=v.reviewed_at&&v.reviewed_at-v.lookup_observed_at<=300000&&v.reviewed_at<=now&&
  (v.outcome==='accepted'?id(v.receipt_id):(v.outcome==='rejected'||v.outcome==='unknown')&&v.receipt_id==='');
}
async function context(request:unknown,trusted:unknown,now:number){
 if(!object(request)||!exact(request,['reservation_id','attempt_id'])||!id(request.reservation_id)||!id(request.attempt_id)||!stamp(now)||!object(trusted))return null;
 const {reservation,primary,reviewer,originalOutcome,history,providerAccount}=trusted;
 if(!object(reservation)||reservation.source!=='independent-consumption-read'||reservation.state!=='consumed'||
  reservation.reservation_id!==request.reservation_id||reservation.attempt_id!==request.attempt_id||
  !id(reservation.tenant_id)||!id(reservation.actor_id)||!id(reservation.command_key)||!sha(reservation.fingerprint)||!id(reservation.primary_id))return null;
 const binding:Binding={tenant_id:reservation.tenant_id,actor_id:reservation.actor_id,command_key:reservation.command_key,fingerprint:reservation.fingerprint,primary_id:reservation.primary_id,reservation_id:request.reservation_id};
 const attempt=request.attempt_id;
 if(!object(reviewer)||reviewer.source!=='authenticated-reconciliation-reviewer'||!id(reviewer.id)||reviewer.id===binding.actor_id||
  reviewer.tenant_id!==binding.tenant_id||reviewer.active!==true||reviewer.approved!==true||reviewer.review_grant_verified!==true||
  !fresh(reviewer.verified_at,now)||!stamp(reviewer.expires_at)||reviewer.expires_at<=now)return null;
 if(!object(primary)||primary.source!=='independent-storage-read'||primary.id!==binding.primary_id||primary.tenant_id!==binding.tenant_id||
  primary.author_id!==binding.actor_id||primary.command_key!==binding.command_key||!stamp(primary.persisted_at)||primary.persisted_at>now||
  !Array.isArray(primary.recipient_emails)||!primary.recipient_emails.every(x=>typeof x==='string'))return null;
 const intent=canonicalEmployeeEmailIntent({action:primary.action,command_key:primary.command_key,subject:primary.subject,body:primary.body,recipient_ids:primary.recipient_ids});
 if(!intent||await dispatchFingerprint(intent,binding.actor_id,binding.tenant_id,primary.recipient_emails)!==binding.fingerprint)return null;
 if(!object(originalOutcome)||originalOutcome.source!=='independent-original-outcome-read'||originalOutcome.complete!==true||!matches(originalOutcome,binding)||
  originalOutcome.attempt_id!==attempt)return null;
 if(originalOutcome.state!=='absent'&&originalOutcome.state!=='unknown')return null;
 const original:Original=originalOutcome.state;
 if(original==='absent'){if(originalOutcome.record!==null)return null;}
 else if(original==='unknown'){
  const observed=originalOutcome.record;
  if(!object(observed)||!matches(observed,binding)||observed.attempt_id!==attempt||observed.outcome!=='unknown'||observed.receipt_id!=='')return null;
 } // known original definitive outcome is not rewritten or reconciled here
 if(!object(providerAccount)||providerAccount.source!=='independent-provider-account-binding'||!matches(providerAccount,binding)||
  providerAccount.attempt_id!==attempt||!id(providerAccount.account_id)||providerAccount.idempotency_key!==binding.fingerprint)return null;
 const account=providerAccount.account_id;
 if(!object(history)||history.source!=='independent-reconciliation-history-read'||history.complete!==true||!matches(history,binding)||
  history.attempt_id!==attempt||!Array.isArray(history.entries)||history.entries.length>250||
  history.revision!==history.entries.length)return null;
 const entries:Evidence[]=[];
 for(const [index,e] of history.entries.entries()){
  if(!validEvidence(e,binding,attempt,account,original,now)||e.sequence!==index+1||entries.some(prior=>prior.review_id===e.review_id||prior.lookup_id===e.lookup_id||prior.reviewed_at>e.reviewed_at))return null;
  entries.push(e);
 }
 // A known definitive reviewed result is final for this inactive policy.
 if(entries.slice(0,-1).some(e=>e.outcome!=='unknown'))return null;
 return {binding,attempt,reviewer_id:reviewer.id,reviewer_verified_at:reviewer.verified_at,original,account,entries,revision:entries.length};
}
export async function planEmployeeCommunicationReconciliation(request:unknown,trusted:unknown,now:number){
 try{
  const c=await context(request,trusted,now);
  if(!c||!object(trusted)||c.entries.length>=250||c.entries.some(e=>e.outcome!=='unknown'))return held();
  const {assignment,lookup}=trusted;
  if(!object(assignment)||assignment.source!=='server-review-assignment'||!matches(assignment,c.binding)||
   assignment.attempt_id!==c.attempt||assignment.reviewer_id!==c.reviewer_id||!id(assignment.review_id)||
   c.entries.some(e=>e.review_id===assignment.review_id)||assignment.expected_history_revision!==c.revision||
   !stamp(assignment.expires_at)||assignment.expires_at<=now)return held();
  // Provider account/idempotency binding must be trusted from storage. Current
  // outbox has no proven lookup implementation; missing proof is held.
  if(!object(lookup)||lookup.source!=='verified-provider-status-lookup'||lookup.account_id!==c.account||
   lookup.idempotency_key!==c.binding.fingerprint||lookup.attempt_id!==c.attempt||!id(lookup.lookup_id)||!id(lookup.evidence_ref)||
   !fresh(lookup.observed_at,now)||!stamp(lookup.observed_at)||typeof lookup.definitive!=='boolean'||
   !['accepted','rejected','not-found','timeout','ambiguous','unknown'].includes(String(lookup.status)))return held();
  if(c.entries.some(e=>e.lookup_id===lookup.lookup_id))return held();
  const outcome:Outcome=lookup.status==='accepted'&&lookup.definitive===true&&id(lookup.receipt_id)?'accepted':
    lookup.status==='rejected'&&lookup.definitive===true&&lookup.receipt_id===''?'rejected':'unknown';
  const evidence:Evidence={...c.binding,attempt_id:c.attempt,review_id:assignment.review_id,reviewer_id:c.reviewer_id,sequence:c.revision+1,
   original_outcome:c.original,provider_account_id:c.account,provider_key:c.binding.fingerprint,lookup_id:lookup.lookup_id,evidence_ref:lookup.evidence_ref,
   lookup_observed_at:lookup.observed_at,reviewed_at:now,outcome,receipt_id:outcome==='accepted'?String(lookup.receipt_id):''};
  return {state:'eligible-append-only-review' as const,expected_history_revision:c.revision,evidence,...flags};
 }catch{return held();}
}
// Post-state is a new independent complete read, never a write echo; repeat
// the pre-plan from its trusted proof, check current authority and unchanged
// original attempt/outcome, compare every exact prior evidence record plus
// the one expected appended record. Concurrent extra/missing rows => unknown.
export async function confirmEmployeeCommunicationReconciliation(request:unknown,pre:unknown,post:unknown,reviewedAt:number,now:number){
 try{
  if(!stamp(reviewedAt)||!stamp(now)||now<reviewedAt)return uncertain();
  const plan=await planEmployeeCommunicationReconciliation(request,pre,reviewedAt);
  if(plan.state!=='eligible-append-only-review')return uncertain();
  const before=await context(request,pre,reviewedAt),after=await context(request,post,now);
  if(!before||!after||!Object.entries(before.binding).every(([k,v])=>Object.entries(after.binding).some(([kk,vv])=>k===kk&&v===vv))||
   after.attempt!==before.attempt||after.reviewer_id!==before.reviewer_id||after.reviewer_verified_at<reviewedAt||after.account!==before.account||after.original!==before.original||
   after.revision!==plan.expected_history_revision+1||before.entries.some((e,i)=>!equalEvidence(e,after.entries[i]))||
   !equalEvidence(plan.evidence,after.entries[after.entries.length-1]))return uncertain();
  // A provider status review is evidence about this attempt, never delivery.
  return {state:plan.evidence.outcome==='accepted'?'provider-accepted-reconciled' as const:
   plan.evidence.outcome==='rejected'?'provider-rejected-reconciled' as const:'unknown-review-recorded' as const,...flags};
 }catch{return uncertain();}
}

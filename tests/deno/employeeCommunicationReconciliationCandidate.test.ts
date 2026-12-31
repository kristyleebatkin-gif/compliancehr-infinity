import {assert,assertEquals} from 'jsr:@std/assert';
import {dispatchFingerprint} from '../../base44/shared/employeeCommunicationDispatchContract.ts';
import {planEmployeeCommunicationReconciliation as plan,confirmEmployeeCommunicationReconciliation as confirm} from '../../base44/shared/employeeCommunicationReconciliationCandidate.ts';
const now=1_000_000;
const request={reservation_id:'reserve-a',attempt_id:'attempt-a'};
const intent={action:'email-copy',command_key:'cmd-a',subject:'Synthetic subject',body:'Synthetic body',recipient_ids:['recipient-a']};
const flags={delivered:false,auto_retry:false,may_dispatch:false};
const held={state:'withheld',...flags},uncertain={state:'reconciliation-required',...flags};
async function fixture(){
 const fingerprint=await dispatchFingerprint(intent,'actor-a','tenant-a',['a@example.invalid']);assert(fingerprint);
 const binding={tenant_id:'tenant-a',actor_id:'actor-a',command_key:'cmd-a',fingerprint,primary_id:'primary-a',reservation_id:'reserve-a'};
 const common={...binding,attempt_id:'attempt-a'};
 return {
  primary:{source:'independent-storage-read',id:'primary-a',tenant_id:'tenant-a',author_id:'actor-a',...intent,recipient_emails:['a@example.invalid'],persisted_at:now-1000},
  reservation:{source:'independent-consumption-read',state:'consumed',...common},
  reviewer:{source:'authenticated-reconciliation-reviewer',id:'reviewer-a',tenant_id:'tenant-a',active:true,approved:true,review_grant_verified:true,verified_at:now-10,expires_at:now+1000},
  originalOutcome:{source:'independent-original-outcome-read',complete:true,...common,state:'absent',record:null as unknown},
  providerAccount:{source:'independent-provider-account-binding',...common,account_id:'provider-account-a',idempotency_key:fingerprint},
  history:{source:'independent-reconciliation-history-read',complete:true,...common,revision:0,entries:[] as Record<string,unknown>[]},
  assignment:{source:'server-review-assignment',...common,reviewer_id:'reviewer-a',review_id:'review-a',expected_history_revision:0,expires_at:now+1000},
  lookup:{source:'verified-provider-status-lookup',account_id:'provider-account-a',idempotency_key:fingerprint,attempt_id:'attempt-a',lookup_id:'lookup-a',evidence_ref:'evidence-a',observed_at:now-20,definitive:true,status:'accepted',receipt_id:'receipt-a'},
 };
}
type Fixture=Awaited<ReturnType<typeof fixture>>;
async function post(pre:Fixture){
 const p=await plan(request,pre,now);assert(p.state==='eligible-append-only-review');
 const value=structuredClone(pre);
 value.history.entries.push(p.evidence);value.history.revision++;value.reviewer.verified_at=now;
 return {p,value};
}
Deno.test('reconciliation exact provider acceptance yields evidence proposal then separate confirmed historical review, never delivered',async()=>{
 const f=await fixture();const {p,value}=await post(f);assertEquals(p.expected_history_revision,0);assertEquals(p.evidence.outcome,'accepted');assertEquals(p.evidence.receipt_id,'receipt-a');
 assertEquals(p.evidence.reviewer_id,'reviewer-a');assertEquals(p.evidence.provider_key,f.reservation.fingerprint);
 assertEquals(await confirm(request,f,value,now,now+1),{state:'provider-accepted-reconciled',...flags});
});
Deno.test('reconciliation requires explicit definitive provider rejection, not missing record',async()=>{
 const f=await fixture();f.lookup.status='rejected';f.lookup.receipt_id='';
 const {p,value}=await post(f);assertEquals(p.evidence.outcome,'rejected');
 assertEquals(await confirm(request,f,value,now,now+1),{state:'provider-rejected-reconciled',...flags});
});
Deno.test('not found, timeout, ambiguity, nondefinitive response or missing accepted receipt remain unknown',async()=>{
 for(const [status,definitive,receipt_id] of [['not-found',true,''],['timeout',false,''],['ambiguous',false,''],['accepted',false,'receipt-a'],['accepted',true,''],['rejected',false,'']] as const){
  const f=await fixture();Object.assign(f.lookup,{status,definitive,receipt_id});
  const {p,value}=await post(f);assertEquals(p.evidence.outcome,'unknown');assertEquals(p.evidence.receipt_id,'');
  assertEquals(await confirm(request,f,value,now,now+1),{state:'unknown-review-recorded',...flags});
 }
});
Deno.test('caller-supplied authority/invalid request withheld',async()=>{
 const f=await fixture();
 for(const bad of [{...request,tenant_id:'tenant-a'},{...request,reviewer_id:'reviewer-a'},{...request,attempt_id:'different'},null])assertEquals(await plan(bad,f,now),held);
});
Deno.test('independent current reviewer scope, active approval, grant expiry and freshness enforced',async()=>{
 for(const change of [{id:'actor-a'},{tenant_id:'tenant-b'},{active:false},{approved:false},{review_grant_verified:false},{expires_at:now},{verified_at:now-300001},{source:'request-json'}]){
  const f=await fixture();Object.assign(f.reviewer,change);assertEquals(await plan(request,f,now),held);
 }
});
Deno.test('exact persisted primary command content and consumed reservation fingerprint/identity binding required',async()=>{
 for(const change of [{id:'wrong'},{tenant_id:'tenant-b'},{author_id:'other'},{subject:'Changed'},{body:'Changed'},{recipient_emails:['b@example.invalid']},{command_key:'wrong'},{source:'write-echo'}]){
  const f=await fixture();Object.assign(f.primary,change);assertEquals(await plan(request,f,now),held);
 }
 for(const change of [{state:'reserved'},{attempt_id:'wrong'},{fingerprint:'a'.repeat(64)},{primary_id:'wrong'},{source:'write-echo'}]){
  const f=await fixture();Object.assign(f.reservation,change);assertEquals(await plan(request,f,now),held);
 }
});
Deno.test('missing original outcome must be independently complete; existing definitive original outcome withheld',async()=>{
 for(const change of [{complete:false},{source:'write-echo'},{state:'accepted'},{record:{}},{attempt_id:'wrong'}]){
  const f=await fixture();Object.assign(f.originalOutcome,change);assertEquals(await plan(request,f,now),held);
 }
 const f=await fixture();f.originalOutcome.state='unknown';f.originalOutcome.record={...f.reservation,outcome:'unknown',receipt_id:''};
 const {p,value}=await post(f);assertEquals(p.evidence.original_outcome,'unknown');
 assertEquals(await confirm(request,f,value,now,now+1),{state:'provider-accepted-reconciled',...flags});
});
Deno.test('wrong or unverified provider account/lookup key, attempt, freshness and evidence cannot create proposal',async()=>{
 for(const change of [{account_id:'other'},{idempotency_key:'wrong'},{attempt_id:'wrong'},{source:'request-json'}]){
  const f=await fixture();Object.assign(f.providerAccount,change);assertEquals(await plan(request,f,now),held);
 }
 for(const change of [{account_id:'other'},{idempotency_key:'wrong'},{attempt_id:'wrong'},{observed_at:now-300001},{observed_at:now+1},{evidence_ref:''},{source:'write-echo'},{status:'invented'}]){
  const f=await fixture();Object.assign(f.lookup,change);assertEquals(await plan(request,f,now),held);
 }
 const f=await fixture();assertEquals(await plan(request,{...f,lookup:null},now),held);
});
Deno.test('complete history and exact assignment revision, scope, actor, ID and expiry required',async()=>{
 for(const change of [{complete:false},{revision:1},{source:'write-echo'},{tenant_id:'other'}]){
  const f=await fixture();Object.assign(f.history,change);assertEquals(await plan(request,f,now),held);
 }
 for(const change of [{expected_history_revision:1},{reviewer_id:'other'},{attempt_id:'wrong'},{review_id:''},{expires_at:now},{source:'caller'}]){
  const f=await fixture();Object.assign(f.assignment,change);assertEquals(await plan(request,f,now),held);
 }
});
Deno.test('known definitive prior reviewed outcome is final; no additional proposal or replay',async()=>{
 const f=await fixture();const {value}=await post(f);
 Object.assign(value.assignment,{review_id:'review-b',expected_history_revision:1});Object.assign(value.lookup,{lookup_id:'lookup-b'});
 assertEquals(await plan(request,value,now),held);
});
Deno.test('prior unknown review may receive new verified evidence with unique sequence; no original overwrite',async()=>{
 const f=await fixture();Object.assign(f.lookup,{status:'timeout',definitive:false,receipt_id:''});
 const {value}=await post(f);const prior=structuredClone(value.history.entries);
 Object.assign(value.assignment,{review_id:'review-b',expected_history_revision:1});
 Object.assign(value.lookup,{lookup_id:'lookup-b',status:'accepted',definitive:true,receipt_id:'receipt-b'});
 const {p,value:after}=await post(value);
 assertEquals(p.evidence.sequence,2);assertEquals(after.history.entries.slice(0,1),prior);
 assertEquals(await confirm(request,value,after,now,now+1),{state:'provider-accepted-reconciled',...flags});
});
Deno.test('reused review or lookup ID and duplicate/malformed history are rejected',async()=>{
 const f=await fixture();Object.assign(f.lookup,{status:'timeout',definitive:false,receipt_id:''});
 const {value}=await post(f);value.assignment.expected_history_revision=1;
 assertEquals(await plan(request,value,now),held);
 value.assignment.review_id='review-b';
 assertEquals(await plan(request,value,now),held);
 value.lookup.lookup_id='lookup-b';
 value.history.entries.push({...value.history.entries[0],sequence:2});value.history.revision=2;value.assignment.expected_history_revision=2;
 assertEquals(await plan(request,value,now),held);
});
Deno.test('write echo, missing appended record, changed receipt, extra concurrent record and conflicting outcome stay uncertain',async()=>{
 const f=await fixture();const {value}=await post(f);
 const bads=[structuredClone(f),structuredClone(value),structuredClone(value),structuredClone(value),structuredClone(value)];
 bads[1].history.source='write-echo';bads[2].history.entries[0].receipt_id='wrong';
 bads[3].history.entries.push({...bads[3].history.entries[0],review_id:'review-b',sequence:2});bads[3].history.revision=2;
 bads[4].originalOutcome.state='accepted';
 for(const bad of bads)assertEquals(await confirm(request,f,bad,now,now+1),uncertain);
});
Deno.test('current post-grant, exact scope, unchanged prior history and time order required',async()=>{
 const f=await fixture();const {value}=await post(f);
 for(const change of [{active:false},{id:'other-reviewer'},{expires_at:now+1},{tenant_id:'other'},{verified_at:now-1}]){
  const bad=structuredClone(value);Object.assign(bad.reviewer,change);assertEquals(await confirm(request,f,bad,now,now+1),uncertain);
 }
 assertEquals(await confirm(request,f,value,now,now-1),uncertain);
 const old=await fixture();Object.assign(old.lookup,{status:'timeout',definitive:false,receipt_id:''});
 const first=await post(old);Object.assign(first.value.assignment,{review_id:'review-b',expected_history_revision:1});Object.assign(first.value.lookup,{lookup_id:'lookup-b'});
 const second=await post(first.value);second.value.history.entries[0].evidence_ref='changed-prior';
 assertEquals(await confirm(request,first.value,second.value,now,now+1),uncertain);
});

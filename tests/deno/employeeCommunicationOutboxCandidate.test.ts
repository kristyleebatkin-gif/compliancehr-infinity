import {assertEquals} from "jsr:@std/assert";
import {runStagedEmployeeEmailCommand,type StagedDispatchAdapter} from "../../base44/shared/employeeCommunicationOutboxCandidate.ts";
const now=1000000;
const request={action:'email-copy',command_key:'key-a',subject:'Synthetic subject',body:'Synthetic message',recipient_ids:['staff-a']};
type Prepared=Parameters<StagedDispatchAdapter['persistIntentAndReserve']>[0];
type Binding=Parameters<StagedDispatchAdapter['independentRead']>[0];
type Outcome=Parameters<StagedDispatchAdapter['recordOutcome']>[0];
type Stored={input:Prepared;binding:Binding;consumed:boolean;outcome?:Outcome};
function fixture(failure=''){
 const records=new Map<string,Stored>();const steps:string[]=[];let sends=0,resolves=0;
 const lookup=(b:Binding)=>records.get(b.tenant_id+':'+b.actor_id+':'+b.command_key);
 const proof=()=>({actor:{source:'authenticated-server',id:'actor-a',tenant_id:'tenant-a',active:true,approved:true,dispatch_grant_verified:(failure==='revoke'&&resolves>1)||(failure==='revoke-after-consume'&&resolves>2)?false:true},recipients:[{source:'server-recipient-resolution',id:'staff-a',tenant_id:failure==='foreign-recipient'?'tenant-b':'tenant-a',email:'a@example.invalid',active:true,grant_verified:true}]});
 const adapter:StagedDispatchAdapter={
  async resolveAuthority(){steps.push('authorize');resolves++;return proof();},
  async persistIntentAndReserve(input){
   steps.push('persist');
   if(failure==='before-commit')throw Error('synthetic');
   const key=input.tenantId+':'+input.actorId+':'+input.intent.command_key;
   if(records.has(key))return {source:'transactional-intent-reservation',state:'existing'};
   const binding={tenant_id:input.tenantId,actor_id:input.actorId,command_key:input.intent.command_key,fingerprint:input.fingerprint,primary_id:'primary-a',reservation_id:'reservation-a'};
   records.set(key,{input:structuredClone(input),binding,consumed:false});
   if(failure==='lost-persist-reply')throw Error('synthetic');
   return {source:'transactional-intent-reservation',state:'created',...binding};
  },
  async independentRead(binding){
   steps.push('read-intent');const saved=lookup(binding);
   if(!saved||failure==='missing-read')return null;
   return {primary:{source:'independent-storage-read',id:binding.primary_id,tenant_id:binding.tenant_id,author_id:binding.actor_id,
    ...saved.input.intent,recipient_emails:saved.input.emails,persisted_at:now-2000},
   reservation:{source:'verified-durable-atomic-reservation',id:binding.reservation_id,state:'reserved',consumed:saved.consumed,
    ...binding,reserved_at:now-1000,expires_at:failure==='expired'?now:now+1000}};
  },
  async atomicallyConsume(binding){
   steps.push('consume');const saved=lookup(binding);
   if(!saved||saved.consumed)return {state:'already-consumed'};
   if(failure==='consume-rejected')return {state:'refused'};
   saved.consumed=true;
   if(failure==='lost-consume-reply')throw Error('synthetic');
   return {source:'verified-atomic-consumption',state:'consumed',...binding,attempt_id:'attempt-a'};
  },
  async independentConsumed(binding,attemptId){
   steps.push('read-consumption');
   const saved=lookup(binding);
   if(!saved||!saved.consumed||failure==='missing-consumption')return null;
   return {source:'independent-consumption-read',state:'consumed',...binding,attempt_id:failure==='wrong-consumption'?'other-attempt':attemptId};
  },
  async send(_intent,_emails,key,attemptId){
   steps.push('send');sends++;
   const saved=[...records.values()][0];
   assertEquals(saved.consumed,true);assertEquals(key,saved.input.fingerprint);assertEquals(attemptId,'attempt-a');
   if(failure==='provider-timeout')throw Error('unknown synthetic outcome');
   if(failure==='provider-rejected')return {source:'verified-provider-response',status:'rejected',definitive:true};
   if(failure==='untrusted-provider')return {status:'accepted',receipt_id:'r-a'};
   return {source:'verified-provider-response',status:'accepted',receipt_id:'receipt-a'};
  },
  async recordOutcome(record){
   steps.push('record-outcome');
   if(failure==='outcome-write-fails')throw Error('synthetic');
   const saved=lookup(record);if(saved)saved.outcome=structuredClone(record);
  },
  async independentOutcome(binding){
   steps.push('read-outcome');const saved=lookup(binding);
   if(!saved?.outcome||failure==='outcome-read-fails')return null;
   return {source:failure==='outcome-write-echo'?'write-echo':'independent-outcome-read',...saved.outcome,...(failure==='wrong-outcome'?{receipt_id:'wrong-receipt'}:{})};
  }
 };
 return {adapter,records,steps,sends:()=>sends};
}
const run=(f:ReturnType<typeof fixture>,draft:unknown=request)=>runStagedEmployeeEmailCommand(draft,f.adapter,()=>now);
Deno.test('staged outbox persists, independently reads, consumes, then invokes synthetic provider exactly once and verifies outcome',async()=>{
 const f=fixture();const r=await run(f);
 assertEquals(r,{state:'provider-accepted-recorded',delivered:false,auto_retry:false});
 assertEquals(f.steps,['authorize','persist','read-intent','authorize','consume','read-consumption','authorize','send','record-outcome','read-outcome']);
 assertEquals(f.records.size,1);assertEquals(f.sends(),1);
 assertEquals((await run(f)).state,'reconciliation-required');assertEquals(f.sends(),1);
});
Deno.test('concurrent identical requests use one simulated atomic reservation and one provider attempt',async()=>{
 const f=fixture();const outcomes=await Promise.all([run(f),run(f),run(f)]);
 assertEquals(outcomes.map(r=>r.state).sort(),['provider-accepted-recorded','reconciliation-required','reconciliation-required']);
 assertEquals(f.records.size,1);assertEquals(f.sends(),1);
});
Deno.test('same command key with different payload is not replayed or treated as equivalent',async()=>{
 const f=fixture();await run(f);assertEquals((await run(f,{...request,body:'Changed'})).state,'reconciliation-required');
 assertEquals(f.records.size,1);assertEquals(f.sends(),1);
});
for(const [failure,records,sends] of [['before-commit',0,0],['lost-persist-reply',1,0],['missing-read',1,0],['revoke',1,0],['revoke-after-consume',1,0],['expired',1,0],['consume-rejected',1,0],['lost-consume-reply',1,0],['missing-consumption',1,0],['wrong-consumption',1,0],['provider-timeout',1,1],['untrusted-provider',1,1],['outcome-write-fails',1,1],['outcome-read-fails',1,1],['outcome-write-echo',1,1],['wrong-outcome',1,1]] as const){
 Deno.test('staged outbox safely reconciles '+failure,async()=>{
  const f=fixture(failure);const result=await run(f);
  assertEquals(result,{state:'reconciliation-required',delivered:false,auto_retry:false});
  assertEquals(f.records.size,records);assertEquals(f.sends(),sends);
  if(records){await run(f);assertEquals(f.sends(),sends);}
 });
}
Deno.test('definitive rejected receipt is recorded, never called delivered or automatically retried',async()=>{
 const f=fixture('provider-rejected');assertEquals(await run(f),{state:'provider-rejected-recorded',delivered:false,auto_retry:false});await run(f);assertEquals(f.sends(),1);
});
Deno.test('invalid or caller-supplied authority fields are withheld before adapter calls',async()=>{
 const f=fixture();assertEquals(await run(f,{...request,tenant_id:'foreign'}),{state:'withheld',delivered:false,auto_retry:false});assertEquals(f.steps,[]);
});
Deno.test('foreign resolved recipient is refused before any persistence',async()=>{const f=fixture('foreign-recipient');assertEquals(await run(f),{state:'withheld',delivered:false,auto_retry:false});assertEquals(f.steps,['authorize']);assertEquals(f.records.size,0);assertEquals(f.sends(),0);});

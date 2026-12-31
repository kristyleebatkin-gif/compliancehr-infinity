import { assertEquals } from "jsr:@std/assert";
import { dispatchFingerprint, evaluateEmployeeCommunicationDispatch, classifyEmployeeCommunicationProviderOutcome } from "../../base44/shared/employeeCommunicationDispatchContract.ts";

const now=1000000;
const request={action:'email-copy',command_key:'key-a',subject:'Synthetic subject',body:'Synthetic message',recipient_ids:['staff-b','staff-a']};
async function fixture() {
  return {
    actor:{source:'authenticated-server',id:'actor-a',tenant_id:'tenant-a',active:true,approved:true,dispatch_grant_verified:true},
    recipients:[
      {source:'server-recipient-resolution',id:'staff-a',tenant_id:'tenant-a',email:'a@example.invalid',active:true,grant_verified:true},
      {source:'server-recipient-resolution',id:'staff-b',tenant_id:'tenant-a',email:'b@example.invalid',active:true,grant_verified:true},
    ],
    primary:{source:'independent-storage-read',id:'record-a',tenant_id:'tenant-a',author_id:'actor-a',command_key:'key-a',action:'email-copy',subject:request.subject,body:request.body,recipient_ids:['staff-a','staff-b'],recipient_emails:['a@example.invalid','b@example.invalid'],persisted_at:now-2000},
    reservation:{source:'verified-durable-atomic-reservation',id:'reservation-a',state:'reserved',consumed:false,actor_id:'actor-a',tenant_id:'tenant-a',command_key:'key-a',primary_id:'record-a',fingerprint:await dispatchFingerprint(request,'actor-a','tenant-a',['a@example.invalid','b@example.invalid']),reserved_at:now-1000,expires_at:now+1000}
  };
}
Deno.test('staged email-copy contract requires all server proofs, eligibility never dispatch or delivery',async()=>{
  assertEquals(await evaluateEmployeeCommunicationDispatch(request,await fixture(),now),{allowed:true,state:'eligible-for-controlled-dispatch',delivered:false,auto_retry:false,primary_id:'record-a',reservation_id:'reservation-a'});
});
Deno.test('staged contract canonicalizes unordered stable IDs and binds payload',async()=>{
  const proof=await fixture(); proof.recipients.reverse();
  assertEquals((await evaluateEmployeeCommunicationDispatch({...request,recipient_ids:['staff-a','staff-b']},proof,now)).allowed,true);
  assertEquals((await evaluateEmployeeCommunicationDispatch({...request,body:'Changed'},proof,now)).allowed,false);
});
for(const [label,req] of Object.entries({missing:null,caller_actor:{...request,actor_id:'actor-a'},caller_tenant:{...request,tenant_id:'tenant-a'},unknown_action:{...request,action:'reply'},duplicate:{...request,recipient_ids:['staff-a','staff-a']},empty:{...request,recipient_ids:[]},invalid:{...request,subject:' '}})){
  Deno.test('staged dispatch denies request: '+label,async()=>assertEquals((await evaluateEmployeeCommunicationDispatch(req,await fixture(),now)).allowed,false));
}
const variants: Array<[string,(p:Awaited<ReturnType<typeof fixture>>)=>void]>=[
  ['inactive actor',p=>p.actor.active=false],['unapproved actor',p=>p.actor.approved=false],['revoked actor grant',p=>p.actor.dispatch_grant_verified=false],['wrong actor source',p=>p.actor.source='caller'],
  ['foreign recipient',p=>p.recipients[0].tenant_id='tenant-b'],['revoked recipient grant',p=>p.recipients[0].grant_verified=false],['inactive recipient',p=>p.recipients[0].active=false],
  ['different recipient ID',p=>p.recipients[0].id='staff-c'],['duplicate address',p=>p.recipients[1].email=p.recipients[0].email],
  ['no independent receipt',p=>p.primary.source='write-echo'],['foreign primary',p=>p.primary.tenant_id='tenant-b'],['foreign author',p=>p.primary.author_id='actor-b'],
  ['different subject',p=>p.primary.subject='Changed'],['different recipient',p=>p.primary.recipient_emails[1]='c@example.invalid'],['future persistence',p=>p.primary.persisted_at=now+1],
  ['missing atomic proof',p=>p.reservation.source='filter-then-create'],['already consumed',p=>p.reservation.consumed=true],['wrong state',p=>p.reservation.state='used'],
  ['expired reservation',p=>p.reservation.expires_at=now],['overlong lease',p=>p.reservation.expires_at=now+999999],['reservation before persistence',p=>p.reservation.reserved_at=now-3000],
  ['wrong fingerprint',p=>p.reservation.fingerprint='wrong'],['different primary',p=>p.reservation.primary_id='record-b'],['different command',p=>p.reservation.command_key='key-b'],['wrong tenant',p=>p.reservation.tenant_id='tenant-b']
];
for(const [label,alter] of variants) Deno.test('staged dispatch denies proof: '+label,async()=>{
  const proof=await fixture(); alter(proof);
  assertEquals(await evaluateEmployeeCommunicationDispatch(request,proof,now),{allowed:false,state:'withheld',delivered:false,auto_retry:false});
});
Deno.test('provider acceptance is never delivery; unknown cannot auto-retry',()=>{
  for(const [proof,state] of [[{source:'verified-provider-response',status:'accepted',receipt_id:'receipt-a'},'accepted'],[{source:'verified-provider-response',status:'rejected',definitive:true},'rejected'],[{status:'accepted'},'unknown'],[{source:'verified-provider-response',status:'accepted'},'unknown'],[null,'unknown']] as const)
    assertEquals(classifyEmployeeCommunicationProviderOutcome(proof),{state,delivered:false,auto_retry:false});
});

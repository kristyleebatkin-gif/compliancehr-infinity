import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAM_HANDOVER_CONTRACT, teamHandoverScope, requireCanonicalHandoverResponse, invokeCanonicalTeamHandover } from '../src/lib/teamHandoverContract.js';
const user={id:'sender-a',tenant_id:'tenant-a',role:'Team Leader',account_status:'Active',access_approved:true};
const scope=teamHandoverScope(user),day='2026-12-23';
const item={id:'handover-a',handover_date:day,body:'Synthetic handover',sender_id:user.id,recipient_id:'recipient-a',acknowledgement_state:'awaiting',acknowledged_at:null};
const response={ok:true,contract:TEAM_HANDOVER_CONTRACT,scope,outcome:'recorded_for_recipient',item};
test('handover send requires exact version, recipient, sender, note, date and acknowledged state before draft clear',()=>{
  const args={day,recipientId:'recipient-a',note:' Synthetic handover '};
  assert.equal(requireCanonicalHandoverResponse(response,scope,'send',args),response);
  for(const bad of [{item},{...response,scope:{...scope,tenant_id:'tenant-b'}},{...response,item:{...item,recipient_id:'other'}},{...response,item:{...item,body:'other'}},{...response,item:{...item,handover_date:'2026-12-24'}}]) {
    assert.throws(()=>requireCanonicalHandoverResponse(bad,scope,'send',args));
  }
});
test('handover list rejects duplicates, wrong date or actor and false acknowledgement state',()=>{
  const result={ok:true,contract:TEAM_HANDOVER_CONTRACT,scope,actorId:user.id,items:[item],outstanding:[],recipients:[{id:'recipient-a',name:'Reviewer',role:'Administration'}]};
  assert.equal(requireCanonicalHandoverResponse(result,scope,'list',{day}),result);
  for(const bad of [{...result,items:[item,item]},{...result,items:[{...item,sender_id:'other'}]},{...result,items:[{...item,acknowledgement_state:'recorded',acknowledged_at:'2026-02-30T10:00:00Z'}]},{...result,recipientId:'other',outstanding:[item]},{...result,recipients:[{id:user.id,name:'Self',role:'Administration'}]}])assert.throws(()=>requireCanonicalHandoverResponse(bad,scope,'list',{day}));
});
test('handover account switch/revocation and legacy receipt never clear existing draft or make success claim',async()=>{
  const args={day,recipientId:'recipient-a',note:'Synthetic handover',tenant_id:'forged'};
  let current=user,calls=0;
  const sdk={functions:{invoke:async(name,payload)=>{calls++;assert.equal(payload.tenant_id,'tenant-a');assert.equal(payload.contract,TEAM_HANDOVER_CONTRACT);current={...user,id:'new-account'};return {data:response};}}};
  await assert.rejects(()=>invokeCanonicalTeamHandover(sdk,user,'send',args,()=>current));assert.equal(calls,1);
  current=user;
  await assert.rejects(()=>invokeCanonicalTeamHandover(sdk,{...user,access_approved:false},'send',args,()=>current));assert.equal(calls,1);
  assert.equal(teamHandoverScope({...user,data:{tenant_id:'tenant-b'}}),null);
});

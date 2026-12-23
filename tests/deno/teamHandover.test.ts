import { assertEquals, assertRejects, assertStringIncludes } from 'jsr:@std/assert';
import { approvedHandoverAccounts, handoverAcknowledgement, handoverReminder, readHandoverOutstanding, teamHandoverCommand } from '../../base44/shared/teamHandover.ts';

const tenant='mock-business', day='2026-12-22', now=Date.parse('2026-12-22T06:00:00Z');
const makeUser=(id,role='Administration')=>({id,role,tenant_id:tenant,full_name:'Synthetic '+id,email:id+'@example.test',account_status:'Active',access_approved:true});
const actor=makeUser('sender','Team Leader'), recipient=makeUser('recipient');
const membership=(u)=>({id:'member-'+u.id,tenant_id:tenant,user_id:u.id,user_email:u.email,status:'Active'});
const handover=(id,extra={})=>({id,tenant_id:tenant,handover_date:day,sender_id:actor.id,recipient_id:recipient.id,body:'Synthetic body',...extra});
const request=(action,extra={})=>({tenant_id:tenant,action,day,...extra});
function fixture(users=[actor,recipient],members=users.map(membership),records=[]) {
  const rows={User:users,TenantMembership:members,TeamLeaderHandover:records};
  const writes=[];
  const calls=[];
  const entities={};
  for(const [name,list] of Object.entries(rows))entities[name]={
    filter:async(query,sort,limit=100,skip=0)=>{
      calls.push({name,query,skip});
      return list.filter(r=>Object.entries(query).every(([key,v])=>typeof v==='object' && v?.$lte!==undefined?r[key]<=v.$lte:r[key]===v)).slice(skip,skip+limit);
    },
    get:async(id)=>list.find(r=>r.id===id)||null,
    create:async(payload)=>{writes.push({name,kind:'create',payload});const saved={...payload,id:'new'+writes.length,tenant_id:tenant};list.push(saved);return saved;},
    update:async(id,payload)=>{writes.push({name,kind:'update',id,payload});const row=list.find(r=>r.id===id);Object.assign(row,payload);return row;},
  };
  return {base:{businessId:tenant,asServiceRole:{entities}},entities,writes,calls,rows};
}
Deno.test('requires exact active dated membership and unique registered account; rejects spoofed or duplicate identities',()=>{
  assertEquals(approvedHandoverAccounts([actor,recipient],[membership(actor),membership(recipient)],tenant,day).length,2);
  for(const patch of [{ends_on:'2026-12-21'},{starts_on:'2026-12-23'},{starts_on:'2026-02-30'},{tenant_id:'other'},{status:'Suspended'},{user_email:'stale@example.test'}]){
    assertEquals(approvedHandoverAccounts([actor],[{...membership(actor),...patch}],tenant,day).length,0);
  }
  assertEquals(approvedHandoverAccounts([actor],[membership(actor),{...membership(actor),id:'second'}],tenant,day).length,0);
  assertEquals(approvedHandoverAccounts([actor,{...recipient,email:actor.email}],[membership(actor),membership(recipient)],tenant,day).length,0);
});
Deno.test('unauthorised actor, foreign tenant and bad dates are refused before any write',async()=>{
  for(const caller of [{...actor,access_approved:false},{...actor,tenant_id:'other'},{...actor,role:'Employee'},{...actor,email:'spoof@example.test'}]){
    const f=fixture(); assertEquals((await teamHandoverCommand(f.base,caller,request('send',{note:'Mock',recipientId:recipient.id}),now)).status,403);assertEquals(f.writes.length,0);
  }
  const f=fixture([actor,recipient],[membership(recipient)]);
  assertEquals((await teamHandoverCommand(f.base,actor,request('list'),now)).status,403);
  assertEquals((await teamHandoverCommand(f.base,actor,request('send',{day:'2026-02-30',note:'Mock',recipientId:recipient.id}),now)).status,400);
  assertEquals(f.writes.length,0);
});
Deno.test('recipient selection excludes revoked and wrong-business accounts, including sender self',async()=>{
  for(const other of [{...recipient,account_status:'Suspended'},{...recipient,tenant_id:'other'},{...recipient,access_approved:false}]){
    const f=fixture([actor,other],[membership(actor),membership(other)]);
    assertEquals((await teamHandoverCommand(f.base,actor,request('send',{note:'Mock',recipientId:other.id}),now)).status,400); assertEquals(f.writes.length,0);
  }
  const f=fixture();
  assertEquals((await teamHandoverCommand(f.base,actor,request('send',{note:'Mock',recipientId:actor.id}),now)).status,400); assertEquals(f.writes.length,0);
});
Deno.test('successful create confirms exact actor, recipient and stored record without delivery claim; partial receipt reloads',async()=>{
  const f=fixture();
  const original=f.entities.TeamLeaderHandover.create;
  f.entities.TeamLeaderHandover.create=async(payload)=>({id:(await original(payload)).id});
  const result=await teamHandoverCommand(f.base,actor,request('send',{note:' Synthetic note ',recipientId:recipient.id,recipient_name:'Forged',sender_id:'Forged'}),now);
  assertEquals(result.status,201);assertEquals(result.body.outcome,'recorded_for_recipient');assertEquals(result.body.item.body,'Synthetic note');assertEquals(result.body.item.sender_id,actor.id);assertEquals(result.body.item.recipient_name,recipient.full_name);assertEquals(result.body.item.acknowledgement_state,'awaiting');assertEquals(f.writes.length,1);
});
Deno.test('unknown or wrong create receipt never claims success or retries automatically',async()=>{
  const f=fixture();
  f.entities.TeamLeaderHandover.create=async(payload)=>{f.writes.push(payload);return {id:'wrong',tenant_id:tenant,recipient_id:'other'};};
  const result=await teamHandoverCommand(f.base,actor,request('send',{note:'Mock',recipientId:recipient.id}),now);
  assertEquals(result.status,502);assertEquals(f.writes.length,1);assertEquals(result.body.ok,undefined);
});
Deno.test('only the recipient may acknowledge; repeat is read-only and malformed stored evidence is not overwritten',async()=>{
  const items=[handover('one'),handover('bad',{acknowledged_at:'not a timestamp'}),handover('foreign',{tenant_id:'other'})];
  const f=fixture(undefined,undefined,items);
  for(const [who,id] of [[actor,'one'],[recipient,'foreign']]){
    assertEquals((await teamHandoverCommand(f.base,who,request('acknowledge',{id}),now)).status,404);
  }
  assertEquals((await teamHandoverCommand(f.base,recipient,request('acknowledge',{id:'bad'}),now)).status,409);
  assertEquals(f.writes.length,0);
  const result=await teamHandoverCommand(f.base,recipient,request('acknowledge',{id:'one'}),now);
  assertEquals(result.body.outcome,'acknowledgement_recorded');assertEquals(result.body.item.acknowledged_at,new Date(now).toISOString());
  assertEquals((await teamHandoverCommand(f.base,recipient,request('acknowledge',{id:'one'}),now+60000)).status,200);assertEquals(f.writes.length,1);
});
Deno.test('failed acknowledgement receipt is not manufactured',async()=>{
  const f=fixture(undefined,undefined,[handover('one')]);
  f.entities.TeamLeaderHandover.update=async()=>({id:'one'});
  const result=await teamHandoverCommand(f.base,recipient,request('acknowledge',{id:'one'}),now);
  assertEquals(result.status,502);assertEquals(result.body.ok,undefined);assertEquals(f.rows.TeamLeaderHandover[0].acknowledged_at,undefined);
});
Deno.test('complete paginated lists include prior outstanding recipient handovers and exclude other recipients',async()=>{
  const users=[actor,recipient,...Array.from({length:110},(_,i)=>makeUser('staff'+i))];
  const items=[...Array.from({length:110},(_,i)=>handover('rec'+i)),handover('older',{handover_date:'2026-12-21'}),handover('other',{recipient_id:'someone'}),handover('acked',{handover_date:'2026-12-21',acknowledged_at:new Date(now-1000).toISOString()})];
  const f=fixture(users,users.map(membership),items);
  const result=await teamHandoverCommand(f.base,recipient,request('list'),now);
  assertEquals(result.status,200);assertEquals(result.body.items.length,110);assertEquals(result.body.outstanding.map(x=>x.id),['older']);assertEquals(result.body.recipients.length,111);
  assertEquals(f.calls.some(c=>c.skip===100),true);
  const reminder=handoverReminder(items[110],recipient.role,now);
  assertEquals(reminder.href,'/today');assertStringIncludes(reminder.message,'2026-12-21');assertEquals(JSON.stringify(reminder).includes('Synthetic body'),false);
});
Deno.test('malformed or repeated pages and mismatched scope fail visibly, not as no outstanding work',async()=>{
  const dao={filter:async()=>({items:[]})};
  await assertRejects(()=>readHandoverOutstanding(dao,tenant,recipient.id,day,now));
  await assertRejects(()=>readHandoverOutstanding({filter:async()=>[handover('p',{recipient_id:'other'})]},tenant,recipient.id,day,now));
});
Deno.test('acknowledgement evidence rejects future, invalid and ambiguous timestamps',()=>{
  for(const timestamp of ['2026-02-30T00:00:00Z','2026-12-22T24:00:00Z','2026-12-23T00:00:00Z','2026-12-22','2026-12-22T00:00:00']){
    assertEquals(handoverAcknowledgement({acknowledged_at:timestamp},now),'review');
  }
  assertEquals(handoverAcknowledgement({},now),'awaiting');
});

Deno.test('AT22-HO: echoed full create or acknowledgement payload is not independent persisted evidence',async()=>{
  const f=fixture(undefined,undefined,[handover('one')]);
  f.entities.TeamLeaderHandover.create=async(payload)=>({...payload,id:'not-stored',tenant_id:tenant});
  const send=await teamHandoverCommand(f.base,actor,request('send',{note:'Mock',recipientId:recipient.id}),now);
  assertEquals(send.status,502);assertEquals(send.body.ok,undefined);
  f.entities.TeamLeaderHandover.update=async(id,payload)=>({...handover(id),...payload});
  const ack=await teamHandoverCommand(f.base,recipient,request('acknowledge',{id:'one'}),now);
  assertEquals(ack.status,502);assertEquals(ack.body.ok,undefined);
  assertEquals(f.rows.TeamLeaderHandover[0].acknowledged_at,undefined);
});

Deno.test('AT22 Handover staged server contract requires version and exact authenticated scope before any read',async()=>{
  const {canonicalTeamHandoverResponse,TEAM_HANDOVER_CONTRACT}=await import('../../base44/shared/teamHandoverContract.ts');
  for(const body of [request('list'),request('list',{contract:TEAM_HANDOVER_CONTRACT,tenant_id:'foreign'})]){
    const f=fixture();f.base.auth={isAuthenticated:async()=>true,me:async()=>actor};
    const result=await canonicalTeamHandoverResponse(f.base,new Request('https://example.test',{method:'POST',body:JSON.stringify(body)}),now);
    assertEquals(result.status,body.contract?403:400);assertEquals(f.calls.length,0);assertEquals(f.writes.length,0);
  }
});
Deno.test('AT22 Handover staged authenticated server receipts carry version and exact scope; uncertain write is not success',async()=>{
  const {canonicalTeamHandoverResponse,TEAM_HANDOVER_CONTRACT}=await import('../../base44/shared/teamHandoverContract.ts');
  const f=fixture();f.base.auth={isAuthenticated:async()=>true,me:async()=>actor};
  const makeRequest=()=>new Request('https://example.test',{method:'POST',body:JSON.stringify(request('send',{contract:TEAM_HANDOVER_CONTRACT,note:'Synthetic note',recipientId:recipient.id}))});
  const result=await canonicalTeamHandoverResponse(f.base,makeRequest(),now);
  assertEquals(result.status,201);const receipt=await result.json();assertEquals(receipt.scope,{tenant_id:tenant,actor_id:actor.id,role:actor.role});assertEquals(receipt.contract,TEAM_HANDOVER_CONTRACT);assertEquals(receipt.outcome,'recorded_for_recipient');
  f.entities.TeamLeaderHandover.create=async()=>({id:'unknown'});
  const unknown=await canonicalTeamHandoverResponse(f.base,makeRequest(),now);assertEquals(unknown.status,502);assertEquals((await unknown.json()).ok,undefined);
});

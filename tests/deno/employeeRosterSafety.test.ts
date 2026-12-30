import { assertEquals, assertRejects } from 'jsr:@std/assert';
import { canonicalEmployeeRosterAction, canonicalEmployeeRosterResponse, EMPLOYEE_ROSTER_CONTRACT } from '../../base44/shared/employeeRosterSafety.ts';

const tenant='tenant-a', now=Date.parse('2026-12-23T02:00:00Z'), day='2026-12-23';
const actor={id:'user-a',tenant_id:tenant,personal_staff_profile_id:'staff-a',role:'Employee',email:'worker@example.test',account_status:'Active',access_approved:true};
const membership={id:'member-a',tenant_id:tenant,user_id:actor.id,status:'Active',membership_role:'Employee',user_email:actor.email,starts_on:'2026-01-01'};
const worker={id:'staff-a',tenant_id:tenant,email:actor.email,full_name:'Synthetic duplicate name',status:'Active'};
const person={id:'person-a',tenant_id:tenant,full_name:'Synthetic participant',status:'Active',admin_approved:true};
const shift={id:'shift-a',tenant_id:tenant,staff_profile_id:worker.id,employee_name:worker.full_name,participant_id:person.id,participant_name:person.full_name,date:day,status:'Scheduled',start_time:'12:00',end_time:'14:00',staff_confirmation:'Pending',updated_date:'2026-12-23T00:00:00Z'};
const check={id:'screening-a',tenant_id:tenant,staff_id:worker.id,staff_name:worker.full_name,record_type:'Screening Verification',screening_type:'NDIS Worker Screening',record_date:'2026-12-01',verification_date:'2026-12-01',expiry_date:'2028-01-01',status:'Verified',reviewer:'Synthetic reviewer',verification_source:'Synthetic check',verification_reference:'synthetic-only'};
const body=(action,extra={})=>({contract:EMPLOYEE_ROSTER_CONTRACT,tenant_id:tenant,action,...extra});
const request=(action,extra={})=>new Request('https://example.test/roster',{method:'POST',body:JSON.stringify(body(action,extra))});
const match=(row,query)=>Object.entries(query).every(([k,v])=>{
  if(v && typeof v==='object') {
    if ('$in' in v) return v.$in.includes(row[k] ?? null);
    return (!('$gte' in v) || row[k]>=v.$gte) && (!('$lte' in v) || row[k]<=v.$lte);
  }
  return row[k]===v;
});
function fixture({user=actor,authenticated=true,staff=[worker],members=[membership],persons=[person],shifts=[shift],screening=[check],business=[{id:'business-a',tenant_key:tenant,status:'Active'}]}={}) {
  const rows=structuredClone({StaffProfile:staff,TenantMembership:members,Tenant:business,ParticipantProfile:persons,Shift:shifts,WorkforceAssuranceRecord:screening});
  const writes=[],calls=[];
  const entities=Object.fromEntries(Object.entries(rows).map(([name,list])=>[name,{
    filter:async(q,opt)=>{calls.push({name,q,opt});const selected=list.filter(r=>match(r,q));return {items:structuredClone(selected.slice(0,opt.limit)),has_more:selected.length>opt.limit,next_cursor:selected.length>opt.limit?'next':null};},
    get:async(id)=>structuredClone(list.find(r=>r.id===id) || null),
    updateMany:async(q,change)=>{writes.push({name,q,change});const selected=list.filter(r=>match(r,q));selected.forEach(r=>Object.assign(r,change.$set));return {success:true,updated:selected.length,has_more:false};}
  }]));
  return {base:{businessId:tenant,auth:{isAuthenticated:async()=>authenticated,me:async()=>user},asServiceRole:{entities}},rows,entities,writes,calls};
}
Deno.test('AT22-R01: canonical list scopes by stable employee and participant identity, not duplicate display names',async()=>{
  const other={...shift,id:'shift-b',staff_profile_id:'staff-b'};
  const foreign={...shift,id:'shift-c',tenant_id:'tenant-b'};
  const f=fixture({staff:[worker,{...worker,id:'staff-b',email:'other@example.test'}],shifts:[shift,other,foreign]});
  const result=await canonicalEmployeeRosterAction(f.base,body('list',{from:day,to:day}),now);
  assertEquals(result.items.map(r=>r.id),[shift.id]);assertEquals(result.items[0].action_permissions,['confirm','start']);
  assertEquals(f.calls.find(c=>c.name==='Shift').q,{tenant_id:tenant,staff_profile_id:worker.id,date:{$gte:day,$lte:day}});
  assertEquals(f.writes.length,0);
});
Deno.test('AT22-R02: absent, conflicting, revoked, wrong-tenant and ambiguous identity deny before writes',async()=>{
  const bad=[
    {user:{...actor,account_status:'Suspended'}},
    {user:{...actor,access_approved:false}},
    {user:{...actor,personal_staff_profile_id:null}},
    {user:{...actor,data:{tenant_id:'tenant-b'}}},
    {members:[]},
    {members:[membership,{...membership,id:'duplicate'}]},
    {members:[{...membership,ends_on:'2026-12-22'}]},
    {staff:[{...worker,id:'staff-b'}]},
    {business:[{id:'business-a',tenant_key:tenant,status:'Inactive'}]},
    {authenticated:false}
  ];
  for(const input of bad){
    const f=fixture(input);
    assertEquals((await canonicalEmployeeRosterResponse(f.base,request('start',{shift_id:shift.id}))).status,input.authenticated===false?401:403);
    assertEquals(f.writes.length,0);
  }
  const f=fixture();
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{tenant_id:'tenant-b',shift_id:shift.id}),now));assertEquals(f.writes.length,0);
});
Deno.test('AT22-R03: direct action refuses foreign, unlinked, mismatched and inactive participant assignments',async()=>{
  for(const invalid of [{tenant_id:'tenant-b'},{staff_profile_id:'staff-b'},{participant_id:null},{participant_name:'Different display name'}]){
    const f=fixture({shifts:[{...shift,...invalid}]});
    await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id}),now));assertEquals(f.writes.length,0);
  }
  const f=fixture({persons:[{...person,admin_approved:false}]});
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id}),now));assertEquals(f.writes.length,0);
});
Deno.test('AT22-R04: start and finish preserve attendance evidence and require exact conditional write and readback',async()=>{
  const f=fixture();
  const started=await canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id,status:'Completed',clock_in:'forged'}),now);
  assertEquals(started.clock_in,new Date(now).toISOString());assertEquals(f.writes[0].q.updated_date,shift.updated_date);
  assertEquals(started.status,'In Progress');
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id}),now+1));
  const finished=await canonicalEmployeeRosterAction(f.base,body('finish',{shift_id:shift.id,approval_status:'Approved'}),now+60000);
  assertEquals(finished.approval_status,'Pending Approval');assertEquals(finished.clock_out,new Date(now+60000).toISOString());
  assertEquals(f.writes.length,2);
});
Deno.test('AT22-R05: false receipt, race conflict and malformed clock evidence never claim recorded attendance',async()=>{
  for(const receipt of [{success:true,updated:1},{success:true,updated:0},{success:true,updated:2}]){
    const f=fixture();f.entities.Shift.updateMany=async()=>receipt;
    await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id}),now));
    assertEquals(f.rows.Shift[0].clock_in,undefined);
  }
  const f=fixture({shifts:[{...shift,status:'In Progress',clock_in:'2026-12-22T24:00:00Z'}]});
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('finish',{shift_id:shift.id}),now));assertEquals(f.writes.length,0);
});
Deno.test('AT22-R06: deactivated participant does not block valid clock-out, but unrelated details are redacted',async()=>{
  const f=fixture({persons:[{...person,status:'Inactive'}],shifts:[{...shift,status:'In Progress',clock_in:'2026-12-23T01:00:00Z',notes:'Private fixture'}]});
  const result=await canonicalEmployeeRosterAction(f.base,body('list',{from:day,to:day}),now);
  assertEquals(result.items[0].action_permissions,['finish']);assertEquals(result.items[0].attendance_only,true);assertEquals(result.items[0].notes,undefined);assertEquals(result.items[0].participant_name,undefined);
  assertEquals((await canonicalEmployeeRosterAction(f.base,body('finish',{shift_id:shift.id}),now)).status,'Completed');
});
Deno.test('AT22-R07: malformed or partial pages are unavailable rather than a verified empty roster',async()=>{
  const f=fixture();f.entities.ParticipantProfile.filter=async()=>({items:[person],has_more:true,next_cursor:'next'});
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('list',{from:day,to:day}),now));assertEquals(f.writes.length,0);
  const g=fixture();g.entities.Shift.filter=async()=>({items:[shift,shift],has_more:false});
  await assertRejects(()=>canonicalEmployeeRosterAction(g.base,body('list',{from:day,to:day}),now));assertEquals(g.writes.length,0);
});

Deno.test('canonical roster denies start/confirm on declined or invalid-date assignment',async()=>{
  for(const invalid of [{staff_confirmation:'Declined'},{date:'2026-02-30'}]){
    const f=fixture({shifts:[{...shift,...invalid}]});
    for(const action of ['confirm','start'])await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body(action,{shift_id:shift.id}),now));
    assertEquals(f.writes.length,0);
  }
});

Deno.test('staged server roster refuses confirm and start without a uniquely verified current screening before any write',async()=>{
  for(const screening of [[],[{...check,status:'Draft'}],[{...check,expiry_date:'2026-12-22'}],[{...check,tenant_id:'tenant-b'}],[check,{...check,id:'duplicate'}]]) {
    const f=fixture({screening});
    const result=await canonicalEmployeeRosterAction(f.base,body('list',{from:day,to:day}),now);
    assertEquals(result.items[0].action_permissions,[]);
    for(const action of ['confirm','start'])await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body(action,{shift_id:shift.id}),now));
    assertEquals(f.writes.length,0);
  }
});
Deno.test('staged server roster fails closed on screening read failure or partial results, but records valid clock-out',async()=>{
  const f=fixture();
  f.entities.WorkforceAssuranceRecord.filter=async()=>({items:[check],has_more:true,next_cursor:'more'});
  await assertRejects(()=>canonicalEmployeeRosterAction(f.base,body('start',{shift_id:shift.id}),now));
  assertEquals(f.writes.length,0);
  const g=fixture({shifts:[{...shift,status:'In Progress',clock_in:'2026-12-23T01:00:00Z'}]});
  g.entities.WorkforceAssuranceRecord.filter=async()=>{throw new Error('Unavailable')};
  const result=await canonicalEmployeeRosterAction(g.base,body('finish',{shift_id:shift.id}),now);
  assertEquals(result.status,'Completed');assertEquals(g.writes.length,1);
});

// Synthetic, offline integration fixture ONLY. No SDK, hosted API, browser, file service,
// credentials, network or real data. Fixture adapter is not an active authorization boundary.
// Exercises actual candidate functions through an in-memory request/evidence/side-effect seam.
import assert from 'node:assert/strict';
import { OPTION_A, OWNER_CHANNELS, OWNER_DENIAL, ownerAttemptEvent, ownerRawRead, projectOwnerMetadata } from '../../base44/shared/platformOwnerOptionA.ts';
import { proposedBusinessBoundary, syntheticAccessBoundary, candidateJobTarget } from '../../scripts/option-a-release-plan.mjs';
import { authorizeOptionAJob, authorizeOptionAJobRecord } from '../../base44/shared/optionAJobScopeContract.ts';

const now='2026-12-23T00:05:00.000Z', day='2026-12-23';
const owner={id:'fixture-owner',role:'Platform Owner',account_status:'Active',access_approved:true,session_policy_version:OPTION_A.policy_version};
const tenantPrincipal=(tenant:string)=>({scope:'tenant',nativeRole:'Provider Administrator',active:true,approved:true,tenant});
const CANARY_A='synthetic-private-a-0874', CANARY_B='synthetic-private-b-9612';
const fixtureRows=[
  {entity:'ParticipantProfile',id:'row-a',tenant_id:'tenant-a',name:CANARY_A},
  {entity:'ParticipantProfile',id:'row-b',tenant_id:'tenant-b',name:CANARY_B},
  {entity:'StaffProfile',id:'staff-a',tenant_id:'tenant-a',notes:CANARY_A},
  {entity:'AuditLog',id:'audit-b',tenant_id:'tenant-b',payload:CANARY_B},
  {entity:'ProviderInvoice',id:'invoice-b',tenant_id:'tenant-b',payment_details:CANARY_B},
  {entity:'HelpDeskTicket',id:'ticket-a',tenant_id:'tenant-a',body:CANARY_A},
];
function noCanary(value:unknown){
  const json=JSON.stringify(value);
  assert.ok(!json.includes(CANARY_A), 'tenant A raw canary must not enter output');
  assert.ok(!json.includes(CANARY_B), 'tenant B raw canary must not enter output');
}
function fixtureAdapter(){
  const rows=structuredClone(fixtureRows);
  const actors=new Map<string,any>([
    ['owner-session',{kind:'owner',principal:owner}],
    ['owner-stale-session',{kind:'owner',principal:{...owner,session_policy_version:'POL-2026-11-14-FULL-OWNER'}}],
    ['tenant-a-session',{kind:'tenant',principal:tenantPrincipal('tenant-a')}],
    ['tenant-b-session',{kind:'tenant',principal:tenantPrincipal('tenant-b')}],
    ['tenant-revoked-session',{kind:'tenant',principal:{...tenantPrincipal('tenant-a'),active:false}}],
    ['legacy-admin-session',{kind:'tenant',principal:{...tenantPrincipal('tenant-a'),nativeRole:'admin'}}],
  ]);
  const calls={rawLookups:0,rawOutput:0,writes:0,attempts:[] as unknown[]};
  // Independent synthetic auth/provenance derived here, never from input markers.
  function request(input:any){
    const actor=actors.get(input?.session);
    if(!actor||!OWNER_CHANNELS.includes(input.channel))return OWNER_DENIAL;
    if(actor.kind==='owner'){
      if(input.intent==='metadata'){
        // Fixture trusted derived view, not caller-provided metadata or raw record.
        const safe=projectOwnerMetadata(actor.principal,input.channel,{
          source:'verified-derived-owner-view',kind:'tenant',
          row:{tenant_id:'tenant-a',tenant_name:'Synthetic Provider A',status:'active',onboarding_date:day,raw_name:CANARY_A,notes:CANARY_B}
        });
        return safe?{status:200,body:safe}:OWNER_DENIAL;
      }
      // No row lookup prior to raw-read refusal. Forged provenance ignored.
      const allowed=ownerRawRead(actor.principal,input.channel,input.entity);
      const event=input.intent==='read'?ownerAttemptEvent(actor.principal,input.channel,null,'read_single','denied',now):null;
      if(event)calls.attempts.push(event);
      return allowed;
    }
    // Scope predicate isn't a native role/channel model; fixture serves three ordinary tenant channels.
    if(!['ui','rest','mcp'].includes(input.channel))return OWNER_DENIAL;
    calls.rawLookups++;
    const row=rows.find(r=>r.entity===input.entity&&r.id===input.id);
    if(input.intent==='create'){
      const proposed={entity:input.entity,id:input.id,tenant_id:input.tenant_id,name:'new synthetic'};
      if(row||!syntheticAccessBoundary(actor.principal,proposed))return OWNER_DENIAL;
      rows.push(proposed);calls.writes++;return {status:200,body:{id:proposed.id}};
    }
    if(!row||!syntheticAccessBoundary(actor.principal,row))return OWNER_DENIAL;
    if(input.intent==='update'){
      // Candidate business scope must protect before AND after update; test adapter never retags.
      const proposed={...row,tenant_id:input.tenant_id};
      if(!syntheticAccessBoundary(actor.principal,proposed))return OWNER_DENIAL;
      Object.assign(row,{name:'updated synthetic'});calls.writes++;return {status:200,body:{id:row.id}};
    }
    if(input.intent==='read'){calls.rawOutput++;return {status:200,body:structuredClone(row)};}
    return OWNER_DENIAL;
  }
  return {request,calls,rows};
}

Deno.test('Option A offline integration: every candidate channel denies owner raw existing/missing rows before lookup or side-effect',()=>{
  const f=fixtureAdapter();
  for(const channel of OWNER_CHANNELS){
    for(const r of fixtureRows){
      for(const id of [r.id,'missing-identifier']){
        const result=f.request({session:'owner-session',intent:'read',channel,entity:r.entity,id,actor:tenantPrincipal(r.tenant_id),provenance:{verifiedPlatformPublished:true}});
        assert.deepEqual(result,OWNER_DENIAL);noCanary(result);
      }
    }
    assert.deepEqual(f.request({session:'owner-session',intent:'update',channel,entity:'StaffProfile',id:'staff-a',tenant_id:'tenant-a'}),OWNER_DENIAL);
    assert.deepEqual(f.request({session:'owner-stale-session',intent:'read',channel,entity:'ParticipantProfile',id:'row-a',principal:owner}),OWNER_DENIAL);
    assert.deepEqual(f.request({session:'unknown',intent:'read',channel,entity:'ParticipantProfile',id:'row-a',principal:owner}),OWNER_DENIAL);
  }
  assert.equal(f.calls.rawLookups,0);assert.equal(f.calls.rawOutput,0);assert.equal(f.calls.writes,0);
  assert.equal(f.calls.attempts.length,OWNER_CHANNELS.length*2*fixtureRows.length);
  for(const event of f.calls.attempts)noCanary(event);
});

Deno.test('Option A offline integration: trusted derived view is isolated from raw records and caller-supplied metadata',()=>{
  const f=fixtureAdapter();
  for(const channel of OWNER_CHANNELS){
    const result=f.request({session:'owner-session',intent:'metadata',channel,metadata:{tenant_id:'tenant-b',tenant_name:CANARY_B},source:'verified-derived-owner-view'});
    assert.deepEqual(result,{status:200,body:{tenant_id:'tenant-a',tenant_name:'Synthetic Provider A',status:'active',onboarding_date:day}});noCanary(result);
    assert.deepEqual(f.request({session:'owner-stale-session',intent:'metadata',channel}),OWNER_DENIAL);
  }
  assert.equal(f.calls.rawLookups,0);assert.equal(f.calls.rawOutput,0);assert.equal(f.calls.writes,0);
});

Deno.test('Option A offline integration: same-tenant provider admin positives and cross-tenant/revoked/global-admin negatives',()=>{
  const f=fixtureAdapter();
  for(const channel of ['ui','rest','mcp']){
    for(const [session,own,other] of [['tenant-a-session','row-a','row-b'],['tenant-b-session','row-b','row-a']]){
      const result=f.request({session,intent:'read',channel,entity:'ParticipantProfile',id:own});
      assert.equal(result.status,200);assert.equal(result.body.id,own);
      const denied=f.request({session,intent:'read',channel,entity:'ParticipantProfile',id:other});
      assert.deepEqual(denied,OWNER_DENIAL);noCanary(denied);
    }
    for(const session of ['tenant-revoked-session','legacy-admin-session']){
      assert.deepEqual(f.request({session,intent:'read',channel,entity:'ParticipantProfile',id:'row-a'}),OWNER_DENIAL);
    }
  }
  assert.equal(f.calls.rawOutput,6);assert.equal(f.calls.writes,0);
});

Deno.test('Option A offline integration: tenant-scoped candidate create/update guard checks both old and proposed tenant',()=>{
  const f=fixtureAdapter(), request={session:'tenant-a-session',channel:'rest',entity:'ParticipantProfile'};
  assert.equal(f.request({...request,intent:'create',id:'new-a',tenant_id:'tenant-a'}).status,200);
  assert.deepEqual(f.request({...request,intent:'create',id:'new-b',tenant_id:'tenant-b'}),OWNER_DENIAL);
  assert.deepEqual(f.request({...request,intent:'create',id:'new-blank',tenant_id:''}),OWNER_DENIAL);
  assert.deepEqual(f.request({...request,intent:'update',id:'row-b',tenant_id:'tenant-a'}),OWNER_DENIAL);
  assert.deepEqual(f.request({...request,intent:'update',id:'row-a',tenant_id:'tenant-b'}),OWNER_DENIAL);
  assert.equal(f.request({...request,intent:'update',id:'row-a',tenant_id:'tenant-a'}).status,200);
  assert.equal(f.calls.writes,2);assert.equal(f.rows.find(r=>r.id==='row-b')?.name,CANARY_B);
  assert.equal(f.rows.find(r=>r.id==='row-a')?.tenant_id,'tenant-a');
});

Deno.test('Option A source RLS plan: external positive tenant guard preserves current role clauses on CRUD',()=>{
  const existing={user_condition:{role:'Provider Administrator'}};
  const schema={name:'ParticipantProfile',properties:{tenant_id:{type:'string'}},rls:{read:existing,create:existing,update:existing,delete:existing}};
  const candidate=proposedBusinessBoundary(schema);
  assert.ok(candidate);assert.equal(candidate.releaseStatus,'NOT APPLIED');
  for(const op of ['read','create','update','delete']){
    const [old,guard]=candidate.rls[op].$and;
    assert.deepEqual(old,existing);
    assert.ok(guard.$and.some((x:any)=>x.user_condition?.['data.platform_access_scope']==='tenant'));
    assert.ok(guard.$and.some((x:any)=>x.user_condition?.['data.account_status']==='Active'));
    assert.ok(guard.$and.some((x:any)=>x.user_condition?.['data.access_approved']===true));
    assert.ok(guard.$and.some((x:any)=>x['data.tenant_id']==='{{user.data.tenant_id}}'));
    assert.ok(!JSON.stringify(guard).includes('role":"admin'));
  }
  assert.equal(proposedBusinessBoundary({name:'User',properties:{tenant_id:{type:'string'}}}),null);
  assert.equal(proposedBusinessBoundary({name:'Unknown',properties:{tenant_id:{type:'string'}}}),null);
});

const baseRequest={job_id:'job-a',tenant_id:'tenant-a',function_name:'runReminder',operation:'read',idempotency_key:'idem-a'};
function authority(request=baseRequest){
  return {
    authentication:{verified_by_infrastructure:true,actor_kind:'server-scheduler',active:true,actor_id:'scheduler-a',policy_version:OPTION_A.policy_version,authenticated_at:'2026-12-23T00:04:00.000Z'},
    registered_job:{active:true,policy_version:OPTION_A.policy_version,job_id:'job-a',tenant_id:'tenant-a',function_name:'runReminder',scheduler_actor_id:'scheduler-a',valid_from:'2026-12-23T00:00:00.000Z',expires_at:'2026-12-23T00:10:00.000Z',operations:['read','create','update','delete']},
    reservation:{verified_durable_reservation:true,state:'reserved',consumed:false,reservation_id:'reservation-a',policy_version:OPTION_A.policy_version,job_id:'job-a',tenant_id:'tenant-a',function_name:'runReminder',actor_id:'scheduler-a',operation:request.operation,idempotency_key:request.idempotency_key,reserved_at:'2026-12-23T00:04:30.000Z',expires_at:'2026-12-23T00:06:00.000Z'}
  };
}
const assertRefused=(value:unknown)=>assert.deepEqual(value,{status:'denied',error:'Job scope unavailable.'});

Deno.test('Option A job contract: exact scheduler actor, registered capability, tenant, lease and current policy match',()=>{
  const result=authorizeOptionAJob(baseRequest,authority(),now);
  assert.equal(result.status,'allowed');
  assert.deepEqual(result.scope,{job_id:'job-a',tenant_id:'tenant-a',function_name:'runReminder',actor_id:'scheduler-a',operation:'read',idempotency_key:'idem-a',reservation_id:'reservation-a',policy_version:OPTION_A.policy_version});noCanary(result);
  // Older boolean-only candidate is diagnostic, not sufficient to establish the trust context.
  assert.equal(candidateJobTarget({origin:'verified-server-job',active:true,tenant:'tenant-a',idempotencyVerified:true},'tenant-a'),true);
  assertRefused(authorizeOptionAJob(baseRequest,{origin:'verified-server-job',active:true,tenant:'tenant-a',idempotencyVerified:true},now));
});

Deno.test('Option A job contract: missing, forged, stale or foreign request binding fails closed before work',()=>{
  for(const request of [
    null,{}, {...baseRequest,job_id:'not-registered'}, {...baseRequest,tenant_id:'tenant-b'}, {...baseRequest,tenant_id:'shared'}, {...baseRequest,tenant_id:'__metadata_owner__'},
    {...baseRequest,function_name:'otherFunction'}, {...baseRequest,idempotency_key:'unknown-idem'}, {...baseRequest,operation:'export'},
    {...baseRequest,actor_id:'scheduler-a'}, {...baseRequest,verified_by_infrastructure:true},
  ])assertRefused(authorizeOptionAJob(request,authority(),now));
  assertRefused(authorizeOptionAJob(baseRequest,null,now));
  assertRefused(authorizeOptionAJob(baseRequest,authority(),'not-a-server-time'));
  const good=authority();
  for(const patch of [
    {verified_by_infrastructure:false},{active:false},{actor_kind:'platform-owner'},{actor_kind:'native-admin'},{actor_id:'scheduler-b'},
    {policy_version:'POL-2026-11-14-FULL-OWNER'},{authenticated_at:'2026-12-22T23:59:59.999Z'},{authenticated_at:'2026-12-23T00:05:00.001Z'}
  ])assertRefused(authorizeOptionAJob(baseRequest,{...good,authentication:{...good.authentication,...patch}},now));
  for(const patch of [
    {active:false},{job_id:'other-job'},{tenant_id:'tenant-b'},{scheduler_actor_id:'scheduler-b'},{function_name:'otherFunction'},
    {expires_at:now},{valid_from:'2026-12-23T00:05:00.001Z'},{operations:['create']},{policy_version:'old'},
  ])assertRefused(authorizeOptionAJob(baseRequest,{...good,registered_job:{...good.registered_job,...patch}},now));
});

Deno.test('Option A job contract: durable lease mismatch, expiry, consumed state and replay are rejected',()=>{
  const good=authority();
  for(const patch of [
    {verified_durable_reservation:false},{state:'committed'},{consumed:true},{job_id:'wrong'},{tenant_id:'tenant-b'},{actor_id:'other-scheduler'},
    {function_name:'otherFunction'},{operation:'delete'},{idempotency_key:'wrong'},{reservation_id:''},{policy_version:'old'},
    {expires_at:now},{reserved_at:'2026-12-23T00:05:01.000Z'},{reserved_at:'2026-12-22T23:59:59.999Z'},
    {expires_at:'2026-12-23T00:11:00.000Z'},{reserved_at:'2026-02-30T00:04:00.000Z'}
  ])assertRefused(authorizeOptionAJob(baseRequest,{...good,reservation:{...good.reservation,...patch}},now));
  // In-memory consumption demonstrates use of an independently updated reservation; true atomicity is external.
  let sideEffects=0;
  const dispatch=()=>{
    const result=authorizeOptionAJob(baseRequest,good,now);
    if(result.status!=='allowed')return result;
    good.reservation.consumed=true;good.reservation.state='committed';sideEffects++;
    return result;
  };
  assert.equal(dispatch().status,'allowed');assertRefused(dispatch());assert.equal(sideEffects,1);
});

Deno.test('Option A job contract: candidate row boundary enforces tenant on read, create, update and delete',()=>{
  const cases=[
    ['read',{existing_tenant_id:'tenant-a',target_tenant_id:null},[{existing_tenant_id:'tenant-b',target_tenant_id:null},{existing_tenant_id:null,target_tenant_id:null}]],
    ['create',{existing_tenant_id:null,target_tenant_id:'tenant-a'},[{existing_tenant_id:null,target_tenant_id:'tenant-b'},{existing_tenant_id:'tenant-a',target_tenant_id:'tenant-a'}]],
    ['update',{existing_tenant_id:'tenant-a',target_tenant_id:'tenant-a'},[{existing_tenant_id:'tenant-a',target_tenant_id:'tenant-b'},{existing_tenant_id:'tenant-b',target_tenant_id:'tenant-a'}]],
    ['delete',{existing_tenant_id:'tenant-a',target_tenant_id:null},[{existing_tenant_id:'tenant-b',target_tenant_id:null},{existing_tenant_id:'tenant-a',target_tenant_id:'tenant-a'}]],
  ] as const;
  let effects=0;
  for(const [operation,row,denied] of cases){
    const request={...baseRequest,operation};
    for(const bad of [null,...denied]){
      const res=authorizeOptionAJobRecord(request,authority(request),now,bad);assertRefused(res);noCanary(res);
    }
    const good=authorizeOptionAJobRecord(request,authority(request),now,row);
    assert.equal(good.status,'allowed');noCanary(good);effects++;
  }
  assert.equal(effects,4);
});

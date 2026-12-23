import { assertEquals,assert } from 'jsr:@std/assert';
import { OPTION_A, OWNER_CHANNELS, OWNER_DENIAL, OWNER_CLASSIFIED_ENTITY_COUNT, ownerEntityDisposition, ownerRawRead, projectOwnerMetadata, ownerAttemptEvent, ownerPolicyEvent, isOptionAOwner } from '../../base44/shared/platformOwnerOptionA.ts';
import { BUSINESS_OWNED_ENTITIES, PLATFORM_ENTITIES, SHARED_LIBRARY_ENTITIES, SHARED_WITH_COPIES_ENTITIES } from '../../base44/shared/tenantClassification.ts';
const owner={id:'owner-01',role:'Platform Owner',account_status:'Active',access_approved:true,session_policy_version:OPTION_A.policy_version};
const time='2026-12-23T00:00:00.000Z', day='2026-12-23';
const extra={name:'SYNTHETIC PERSON',email:'private@example.test',payload:{body:'SYNTHETIC PAYLOAD'},description:'SYNTHETIC BODY',staff_id:'worker-1',participant_id:'participant-2',pdf_url:'private-ref',signature:'SYNTHETIC SIGNATURE'};
const view=(kind,row)=>({source:'verified-derived-owner-view',kind,row:{...extra,...row}});
Deno.test('RL07 candidate denies raw business entities, identity, Tenant and unknown entities with identical response on every channel',()=>{
  assertEquals(OWNER_CLASSIFIED_ENTITY_COUNT,244);
  for(const channel of OWNER_CHANNELS)for(const entity of [...BUSINESS_OWNED_ENTITIES,...PLATFORM_ENTITIES,'Unknown','__proto__']){
    assertEquals(ownerRawRead(owner,channel,entity),OWNER_DENIAL);
    assertEquals(ownerRawRead(owner,channel,entity,{verifiedPlatformPublished:true,containsTenantContent:false,tenant_id:'shared'}),OWNER_DENIAL);
  }
});
Deno.test('RL07 every known entity gets an explicit disposition; shared copies cannot impersonate published masters',()=>{
  for(const entity of BUSINESS_OWNED_ENTITIES)assertEquals(ownerEntityDisposition(entity),'deny_raw');
  assertEquals(ownerEntityDisposition('Tenant'),'tenant_metadata_only');
  assertEquals(ownerEntityDisposition('User'),'deny_raw');
  for(const channel of OWNER_CHANNELS){
    for(const e of SHARED_WITH_COPIES_ENTITIES){
      assertEquals(ownerEntityDisposition(e),'verified_shared_master_only');
      for(const p of [{tenant_id:'shared',verifiedPlatformPublished:false,containsTenantContent:false},{tenant_id:'tenant-a',verifiedPlatformPublished:true,containsTenantContent:false},{tenant_id:'shared',verifiedPlatformPublished:true,containsTenantContent:true}])assertEquals(ownerRawRead(owner,channel,e,p),OWNER_DENIAL);
      assertEquals(ownerRawRead(owner,channel,e,{tenant_id:'shared',verifiedPlatformPublished:true,containsTenantContent:false}).status,200);
    }
    for(const e of SHARED_LIBRARY_ENTITIES){
      assertEquals(ownerEntityDisposition(e),'verified_shared_library_only');
      assertEquals(ownerRawRead(owner,channel,e).status,403);
      assertEquals(ownerRawRead(owner,channel,e,{tenant_id:'tenant-a',verifiedPlatformPublished:true,containsTenantContent:false}).status,403);
      assertEquals(ownerRawRead(owner,channel,e,{verifiedPlatformPublished:true,containsTenantContent:false}).status,200);
    }
  }
});
Deno.test('RL07 owner is an explicitly authenticated current-version principal, not tenant admin or old global admin',()=>{
  for(const p of [null,{...owner,role:'admin'},{...owner,role:'Provider Administrator'},{...owner,role:'Admin'},{...owner,access_approved:false},{...owner,account_status:'Suspended'},{...owner,session_policy_version:'POL-2026-11-14-FULL-OWNER'},{...owner,id:'x@example.test'}]){
    assertEquals(isOptionAOwner(p),false); assertEquals(ownerRawRead(p,'mcp','NDISPriceGuideItem',{verifiedPlatformPublished:true,containsTenantContent:false}),OWNER_DENIAL);
    assertEquals(projectOwnerMetadata(p,'ui',view('tenant',{tenant_id:'a',tenant_name:'Synthetic Provider',status:'active',onboarding_date:day})),null);
  }
  assert(isOptionAOwner(owner));assertEquals(ownerRawRead(owner,'unknown','NDISPriceGuideItem',{verifiedPlatformPublished:true,containsTenantContent:false}),OWNER_DENIAL);
});
Deno.test('RL07 tenant projection is an exact allowlist and unverified onboarding evidence cannot be substituted',()=>{
  const row={tenant_id:'a',tenant_name:'Synthetic Provider',status:'active',onboarding_date:day};
  for(const c of OWNER_CHANNELS)assertEquals(projectOwnerMetadata(owner,c,view('tenant',row)),row);
  assertEquals(projectOwnerMetadata(owner,'ui',view('tenant',{...row,onboarding_date:'2026-02-30'})),null);
  assertEquals(projectOwnerMetadata(owner,'ui',{...view('tenant',row),source:'raw-tenant-row'}),null);
});
Deno.test('RL07 usage and operational metrics require valid deidentified structured counts, reject financial or person detail',()=>{
  const usage={tenant_id:'a',metric:'incidents',category:'incident',period_start:day,period_end:day,count:3};
  assertEquals(projectOwnerMetadata(owner,'analytics',view('usage',usage)),usage);
  for(const patch of [{count:NaN},{count:-1},{count:1.5},{category:'SYNTHETIC PERSON'},{period_start:'2026-12-24'},{metric:'payroll'}])assertEquals(projectOwnerMetadata(owner,'analytics',view('usage',{...usage,...patch})),null);
  const facts={tenant_id:'a',metric:'failed_dispatches',category:'email',count:1,observed_at:time};
  assertEquals(projectOwnerMetadata(owner,'ui',view('operations',facts)),facts);
});
Deno.test('RL07 platform subscription billing is distinct from provider invoices and payroll',()=>{
  const billing={tenant_id:'a',plan:'enterprise',cycle:'monthly',invoice_total_minor:8000,currency:'AUD',payment_status:'paid'};
  assertEquals(projectOwnerMetadata(owner,'export',view('platform_billing',{...billing,billing_domain:'platform_subscription'})),billing);
  assertEquals(projectOwnerMetadata(owner,'export',view('platform_billing',{...billing,billing_domain:'provider_invoice'})),null);
  assertEquals(ownerRawRead(owner,'rest','ProviderInvoice'),OWNER_DENIAL);
});
Deno.test('RL07 support body only with exact verified current author grant, never raw ticket description or response',()=>{
  const ticket={tenant_id:'a',ticket_id:'ticket-a',category:'technical',severity:'high',status:'open',created_at:time,resolved_at:null};
  const grant={verifiedAuthorGrant:true,ticket_id:'ticket-a',tenant_id:'a',body:'Explicit shared synthetic body',revoked:false};
  for(const c of OWNER_CHANNELS){
    for(const g of [undefined,{...grant,tenant_id:'b'},{...grant,ticket_id:'ticket-b'},{...grant,revoked:true},{...grant,verifiedAuthorGrant:false}]){
      assertEquals(projectOwnerMetadata(owner,c,view('support_ticket',ticket),g),{...ticket,body_shared:false});
    }
    assertEquals(projectOwnerMetadata(owner,c,view('support_ticket',ticket),grant),{...ticket,body_shared:true,body:grant.body});
  }
});
Deno.test('RL07 audit projection redacts all payload and preserves structurable event evidence; no invented channel or outcome',()=>{
  const audit={tenant_id:'a',actor_id:'actor-12',event_type:'read',timestamp:time,channel:'mcp',outcome:'denied',payload_exists:true};
  for(const c of OWNER_CHANNELS)assertEquals(projectOwnerMetadata(owner,c,view('audit_event',audit)),{...audit,content_redacted:true,redaction_label:'content redacted (Option A policy)'});
  for(const patch of [{actor_id:'name@example.test'},{event_type:'arbitrary private text'},{timestamp:'2026-02-30T00:00:00.000Z'},{channel:undefined},{outcome:undefined},{payload_exists:undefined}])assertEquals(projectOwnerMetadata(owner,'mcp',view('audit_event',{...audit,...patch})),null);
});
Deno.test('RL07 facts and health never return participant/employee or signature details',()=>{
  const facts={tenant_id:'a',kind:'service_agreement',acknowledged:true,acknowledged_date:day,version_id:'version-1'};
  assertEquals(projectOwnerMetadata(owner,'pdf',view('acknowledgement',facts)),facts);
  assertEquals(projectOwnerMetadata(owner,'pdf',view('acknowledgement',{...facts,acknowledged:false})),null);
  const health={metric:'service_status',value:'healthy',observed_at:time};
  assertEquals(projectOwnerMetadata(owner,'ui',view('health',health)),health);
  assertEquals(projectOwnerMetadata(owner,'ui',view('health',{...health,value:'private error detail'})),null);
});
Deno.test('RL07 attempt and policy event plans preserve version, scope and denial only; do not inspect resource existence',()=>{
  for(const c of OWNER_CHANNELS)assertEquals(ownerAttemptEvent(owner,c,'tenant-a','read_single','denied',time),{event_type:'owner_read_refused',actor_id:owner.id,tenant_id:'tenant-a',channel:c,request_shape:'read_single',outcome:'denied',timestamp:time,policy_version:OPTION_A.policy_version});
  assertEquals(ownerAttemptEvent(owner,'mcp','tenant-a','read_person_123','denied',time),null);
  assertEquals(ownerPolicyEvent(time),{event_type:'policy_change',policy_version:OPTION_A.policy_version,effective_date:day,supersedes:OPTION_A.supersedes,timestamp:time});
});

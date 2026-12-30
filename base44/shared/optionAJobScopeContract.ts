// POL-2026-12-23-OPT-A: staged pure scheduler/tenant contract.
// NOT an authentication adapter, job runner, RLS policy, lease store, or active runtime boundary.
// Supply authority only from independently verified infrastructure identity, registered job metadata,
// a durable atomic idempotency reservation and a trusted server clock. Never echo these from a request.
import { OPTION_A } from './platformOwnerOptionA.ts';

export const JOB_SCOPE_CONTRACT = 'option-a-job-binding-v1';
export const MAX_AUTH_AGE_MS = 300_000;
export const MAX_RESERVATION_AGE_MS = 300_000;
const OPERATIONS = ['read','create','update','delete'] as const;
type Operation = typeof OPERATIONS[number];
type Obj = Record<string,unknown>;
const RESERVED_TENANTS = new Set(['shared','__metadata_owner__','__platform_owner__']);
const record = (v:unknown):Obj|null => v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Obj:null;
const key = (v:unknown):v is string => typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const tenant = (v:unknown):v is string => key(v)&&!RESERVED_TENANTS.has(v)&&!v.startsWith('__');
const action = (v:unknown):v is string => typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,99}$/.test(v);
const operation = (v:unknown):v is Operation => typeof v==='string'&&(OPERATIONS as readonly string[]).includes(v);
function time(v:unknown):number|null {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v))return null;
  const n=Date.parse(v);
  return Number.isFinite(n)&&new Date(n).toISOString()===v?n:null;
}
const strictShape=(o:Obj,names:readonly string[])=>Object.keys(o).length===names.length&&names.every(n=>Object.hasOwn(o,n));
const DENY=Object.freeze({status:'denied' as const,error:'Job scope unavailable.'});
export type JobScope=Readonly<{job_id:string;tenant_id:string;function_name:string;actor_id:string;operation:Operation;idempotency_key:string;reservation_id:string;policy_version:string}>;
export type JobScopeResult=Readonly<{status:'allowed';scope:JobScope}>|typeof DENY;

/**
 * Compare untrusted dispatch identifiers against independent trust context.
 * Freshness windows are candidate engineering bounds, not legal/schedule requirements.
 * A matching record and a current reservation do not themselves authenticate the actor, prove
 * the scheduler's binding, or consume an idempotency reservation. The real adapter must do so.
 */
export function authorizeOptionAJob(request:unknown,authority:unknown,serverNow:unknown):JobScopeResult {
  const r=record(request), ctx=record(authority), n=time(serverNow);
  const a=record(ctx?.authentication), b=record(ctx?.registered_job), l=record(ctx?.reservation);
  if(!r||!a||!b||!l||n===null||
     !strictShape(r,['job_id','tenant_id','function_name','operation','idempotency_key'])||
     !key(r.job_id)||!tenant(r.tenant_id)||!action(r.function_name)||!operation(r.operation)||!key(r.idempotency_key))return DENY;
  const authAt=time(a.authenticated_at), from=time(b.valid_from), until=time(b.expires_at),
        leasedAt=time(l.reserved_at), leaseUntil=time(l.expires_at);
  if(a.verified_by_infrastructure!==true||a.actor_kind!=='server-scheduler'||a.active!==true||!key(a.actor_id)||
     a.policy_version!==OPTION_A.policy_version||authAt===null||authAt>n||n-authAt>MAX_AUTH_AGE_MS)return DENY;
  if(b.active!==true||b.policy_version!==OPTION_A.policy_version||b.job_id!==r.job_id||
     b.tenant_id!==r.tenant_id||b.function_name!==r.function_name||b.scheduler_actor_id!==a.actor_id||
     from===null||until===null||from>n||until<=n||from>=until||
     !Array.isArray(b.operations)||!b.operations.length||!b.operations.every(operation)||
     !b.operations.includes(r.operation))return DENY;
  if(l.verified_durable_reservation!==true||l.state!=='reserved'||l.consumed!==false||!key(l.reservation_id)||
     l.policy_version!==OPTION_A.policy_version||l.job_id!==r.job_id||l.tenant_id!==r.tenant_id||
     l.function_name!==r.function_name||l.actor_id!==a.actor_id||l.operation!==r.operation||
     l.idempotency_key!==r.idempotency_key||leasedAt===null||leaseUntil===null||
     leasedAt>n||n-leasedAt>MAX_RESERVATION_AGE_MS||leaseUntil<=n||leasedAt>=leaseUntil||
     leasedAt<from||leaseUntil>until)return DENY;
  return Object.freeze({status:'allowed' as const,scope:Object.freeze({
    job_id:r.job_id,tenant_id:r.tenant_id,function_name:r.function_name,actor_id:a.actor_id,operation:r.operation,
    idempotency_key:r.idempotency_key,reservation_id:l.reservation_id,policy_version:OPTION_A.policy_version
  })});
}

/**
 * Candidate pre/post tenant boundary for one record. On a read, pass independently resolved
 * existing row tenant; on a create, pass target tenant; on update pass both. Missing/foreign
 * records and malformed input return the same refusal. This does not read or mutate any record.
 * Trusted DAO adapter must do lookup, tenant immutability checks and atomic reservation/side effect.
 */
export function authorizeOptionAJobRecord(request:unknown,authority:unknown,serverNow:unknown,rowBinding:unknown):JobScopeResult {
  const result=authorizeOptionAJob(request,authority,serverNow);
  if(result.status!=='allowed')return DENY;
  const row=record(rowBinding);
  if(!row||!strictShape(row,['existing_tenant_id','target_tenant_id']))return DENY;
  const {tenant_id,operation:op}=result.scope;
  if(op==='create')return row.existing_tenant_id===null&&row.target_tenant_id===tenant_id?result:DENY;
  if(op==='update')return row.existing_tenant_id===tenant_id&&row.target_tenant_id===tenant_id?result:DENY;
  return row.existing_tenant_id===tenant_id&&row.target_tenant_id===null?result:DENY;
}

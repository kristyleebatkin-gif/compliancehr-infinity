// POL-2026-12-23-OPT-A: staged pure policy, NOT an activated authorization boundary.
// Trusted infrastructure must establish principal, provenance and scoped data source.
// Never pass browser-supplied objects as principal, provenance or grant.
import { BUSINESS_OWNED_ENTITIES, PLATFORM_ENTITIES, SHARED_LIBRARY_ENTITIES, SHARED_WITH_COPIES_ENTITIES, SHARED_MASTER_TENANT_ID } from './tenantClassification.ts';
export const OPTION_A = Object.freeze({policy_version:'POL-2026-12-23-OPT-A', effective_date:'2026-12-23', supersedes:'POL-2026-11-14-FULL-OWNER', owner_role:'Platform Owner', enforcement:'staged-source-only'});
export const OWNER_CHANNELS = ['ui','rest','graphql','mcp','export','download','pdf','email','admin','database','cache','analytics','search','bulk'] as const;
export type OwnerChannel = typeof OWNER_CHANNELS[number];
type RecordValue = Record<string,unknown>;
export type OwnerPrincipal = {id:unknown;role:unknown;account_status:unknown;access_approved:unknown;session_policy_version:unknown};
const text = (v:unknown, max=160): v is string => typeof v==='string' && v.length>0 && v.length<=max && v.trim()===v && !/[\u0000-\u001f\u007f]/.test(v);
const id = (v:unknown): v is string => typeof v==='string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
const integer = (v:unknown): v is number => typeof v==='number' && Number.isSafeInteger(v)&&v>=0;
const iso = (v:unknown): v is string => typeof v==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
const date = (v:unknown): v is string => typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && iso(v+'T00:00:00.000Z');
const inList = (v:unknown, allowed: readonly string[]) => typeof v==='string' && allowed.includes(v);
export function isOptionAOwner(p:OwnerPrincipal|null|undefined):boolean {
  return !!p && id(p.id) && p.role===OPTION_A.owner_role && p.account_status==='Active' && p.access_approved===true && p.session_policy_version===OPTION_A.policy_version;
}
export type Disposition='deny_raw'|'tenant_metadata_only'|'verified_shared_master_only'|'verified_shared_library_only';
export function ownerEntityDisposition(entity:string):Disposition {
  if (SHARED_WITH_COPIES_ENTITIES.includes(entity)) return 'verified_shared_master_only';
  if (SHARED_LIBRARY_ENTITIES.includes(entity)) return 'verified_shared_library_only';
  if (entity==='Tenant' && PLATFORM_ENTITIES.includes(entity)) return 'tenant_metadata_only';
  // Even known business entities (including ProviderInvoice, User and raw AuditLog)
  // are never exposed as raw rows. Unknown entities must also fail closed.
  return 'deny_raw';
}
export const OWNER_DENIAL = Object.freeze({status:403,body:Object.freeze({error:'Access unavailable.'})});
// Candidate uniform denial, pending lawyer agreement. No entity/row existence check.
export function ownerRawRead(principal:OwnerPrincipal|null,channel:unknown,entity:string,provenance?:{verifiedPlatformPublished:boolean;tenant_id?:unknown;containsTenantContent:boolean}) {
  if (!isOptionAOwner(principal)||!inList(channel,OWNER_CHANNELS)) return OWNER_DENIAL;
  const rule=ownerEntityDisposition(entity);
  if (provenance?.verifiedPlatformPublished===true && provenance.containsTenantContent===false &&
      ((rule==='verified_shared_master_only'&&provenance.tenant_id===SHARED_MASTER_TENANT_ID)||
       (rule==='verified_shared_library_only'&&provenance.tenant_id===undefined))) return {status:200 as const,body:{scope:'verified_shared_content' as const}};
  return OWNER_DENIAL;
}
// Only these derived, trusted and de-identified domains may be returned.
// No object spread, raw payload, dynamic field inclusion or source-record fallback.
export const OWNER_PROJECTIONS=['tenant','usage','platform_billing','support_ticket','health','audit_event','operations','acknowledgement'] as const;
type Projection=typeof OWNER_PROJECTIONS[number];
const usageMetrics=['participants','workers','shifts','incidents','complaints','documents','records_created','records_updated'];
const categories=['all','incident','complaint','document','participant','worker','shift','other'];
const statuses=['active','suspended','onboarding','closed'];
const ticketCategories=['access','billing','technical','feature','other'];
const ticketStates=['new','open','in_progress','resolved','closed'];
const auditEvents=['read','list','create','update','delete','export','login','logout','policy_change','owner_read_refused','acknowledgement'];
type TrustedProjectionInput={source:'verified-derived-owner-view';kind:Projection;row:RecordValue};
type ShareGrant={verifiedAuthorGrant:true;ticket_id:string;tenant_id:string;body:string;revoked:false};
export function projectOwnerMetadata(p:OwnerPrincipal|null,channel:unknown,input:TrustedProjectionInput,grant?:ShareGrant):RecordValue|null {
  if (!isOptionAOwner(p)||!inList(channel,OWNER_CHANNELS)||input?.source!=='verified-derived-owner-view'||!input.row) return null;
  const r=input.row;
  switch(input.kind) {
    case 'tenant':
      if(!id(r.tenant_id)||!text(r.tenant_name)||!inList(r.status,statuses)||!date(r.onboarding_date)) return null;
      return {tenant_id:r.tenant_id,tenant_name:r.tenant_name,status:r.status,onboarding_date:r.onboarding_date};
    case 'usage':
      if(!id(r.tenant_id)||!inList(r.metric,usageMetrics)||!inList(r.category,categories)||!date(r.period_start)||!date(r.period_end)||r.period_start>r.period_end||!integer(r.count)) return null;
      return {tenant_id:r.tenant_id,metric:r.metric,category:r.category,period_start:r.period_start,period_end:r.period_end,count:r.count};
    case 'platform_billing':
      if(!id(r.tenant_id)||r.billing_domain!=='platform_subscription'||!inList(r.plan,['free','basic','standard','professional','enterprise','trial'])||!inList(r.cycle,['monthly','annual'])||!integer(r.invoice_total_minor)||r.currency!=='AUD'||!inList(r.payment_status,['unpaid','paid','overdue','refunded'])) return null;
      return {tenant_id:r.tenant_id,plan:r.plan,cycle:r.cycle,invoice_total_minor:r.invoice_total_minor,currency:r.currency,payment_status:r.payment_status};
    case 'support_ticket': {
      if(!id(r.tenant_id)||!id(r.ticket_id)||!inList(r.category,ticketCategories)||!inList(r.severity,['low','medium','high','critical'])||!inList(r.status,ticketStates)||!iso(r.created_at)||(r.resolved_at!==null&&!iso(r.resolved_at)))return null;
      const share=grant?.verifiedAuthorGrant===true&&grant.revoked===false&&grant.ticket_id===r.ticket_id&&grant.tenant_id===r.tenant_id&&typeof grant.body==='string'&&grant.body.length>0&&grant.body.length<=20000;
      return {tenant_id:r.tenant_id,ticket_id:r.ticket_id,category:r.category,severity:r.severity,status:r.status,created_at:r.created_at,resolved_at:r.resolved_at,body_shared:share,...(share?{body:grant.body}:{})};
    }
    case 'health':
      if(!inList(r.metric,['error_count','response_time_ms','uptime_seconds','service_status'])||
          !(r.metric==='service_status'?inList(r.value,['healthy','degraded','unavailable']):integer(r.value))||!iso(r.observed_at))return null;
      return {metric:r.metric,value:r.value,observed_at:r.observed_at};
    case 'audit_event':
      if(!id(r.tenant_id)||!id(r.actor_id)||!inList(r.event_type,auditEvents)||!iso(r.timestamp)||!inList(r.channel,OWNER_CHANNELS)||!inList(r.outcome,['allowed','denied','failed'])||typeof r.payload_exists!=='boolean')return null;
      return {tenant_id:r.tenant_id,actor_id:r.actor_id,event_type:r.event_type,timestamp:r.timestamp,channel:r.channel,outcome:r.outcome,payload_exists:r.payload_exists,content_redacted:r.payload_exists,redaction_label:r.payload_exists?'content redacted (Option A policy)':null};
    case 'operations':
      if(!id(r.tenant_id)||!inList(r.metric,['scheduled_jobs','queue_depth','failed_dispatches','api_rate_limit'])||!inList(r.category,['all','email','notification','workflow','api','other'])||!integer(r.count)||!iso(r.observed_at))return null;
      return {tenant_id:r.tenant_id,metric:r.metric,category:r.category,count:r.count,observed_at:r.observed_at};
    case 'acknowledgement':
      if(!id(r.tenant_id)||!inList(r.kind,['code_of_conduct','service_agreement'])||!date(r.acknowledged_date)||r.acknowledged!==true||!id(r.version_id))return null;
      return {tenant_id:r.tenant_id,kind:r.kind,acknowledged:true,acknowledged_date:r.acknowledged_date,version_id:r.version_id};
    default: return null;
  }
}
// Payload-free candidate event; trusted caller must persist durably before responding.
// Never include paths, query values, identifiers of requested people, raw errors or record payload.
export function ownerAttemptEvent(p:OwnerPrincipal|null,channel:unknown,tenant:unknown,shape:unknown,outcome:unknown,at:unknown) {
  if(!isOptionAOwner(p)||!inList(channel,OWNER_CHANNELS)||(tenant!==null&&!id(tenant))||!inList(shape,['read_single','read_list','bulk_read','export','download','print','search','aggregate'])||!inList(outcome,['allowed','denied','failed'])||!iso(at))return null;
  return {event_type:outcome==='denied'?'owner_read_refused':'read',actor_id:p!.id,tenant_id:tenant,channel,request_shape:shape,outcome,timestamp:at,policy_version:OPTION_A.policy_version};
}
export function ownerPolicyEvent(at:unknown) {
  return iso(at)?{event_type:'policy_change',policy_version:OPTION_A.policy_version,effective_date:OPTION_A.effective_date,supersedes:OPTION_A.supersedes,timestamp:at}:null;
}
export const OWNER_CLASSIFIED_ENTITY_COUNT=BUSINESS_OWNED_ENTITIES.length+PLATFORM_ENTITIES.length+SHARED_WITH_COPIES_ENTITIES.length+SHARED_LIBRARY_ENTITIES.length;

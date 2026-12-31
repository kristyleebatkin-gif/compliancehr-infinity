// Frontend evidence only: an internal event receipt is not recipient delivery,
// atomic uniqueness, original payload equality or permission certification.
import { functionData, requireSameActor, validId, UNCONFIRMED_WRITE } from './workflowUiReceipts.js';
export const FABRIC_STATES = ['Queued','Delivered','Retrying','Failed','Dead letter','Suppressed','Replayed'];
const ATTEMPT_STATES = ['Delivered','Retrying','Failed','Dead letter','Suppressed'];
const text = (v, max) => typeof v === 'string' && !!v.trim() && v.length <= max;
const timestamp = v => typeof v === 'string' && Number.isFinite(Date.parse(v));
const fail = () => { throw new Error(UNCONFIRMED_WRITE); };
const count = v => Number.isSafeInteger(v) && v >= 0;
const trimmed = (v, max) => (typeof v === 'string' ? v.trim().slice(0,max) : '');
export function fabricStatusLabel(value) {
  return value === 'Delivered' ? 'Internal route recorded' : FABRIC_STATES.includes(value) ? value : 'Unconfirmed';
}
function identity(row) {
  return row && validId(row.id) && text(row.message_ref,200) && text(row.trace_id,200) && text(row.event_key,120) && FABRIC_STATES.includes(row.status);
}
async function expectedKey(tenantId,eventKey,sourceRef,occurredAt) {
  if (!globalThis.crypto?.subtle) fail();
  // Same sorted canonical keys as the existing legacy service. No claim of
  // atomic reservation, or equivalence of payloads sharing these fields.
  const bytes = new TextEncoder().encode(JSON.stringify({eventKey:eventKey.trim(),occurredAt:occurredAt.trim(),sourceRef:sourceRef.trim(),tenantId:tenantId.trim()}));
  const digest = await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return 'sha256:' + Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function checkFabricAttemptHistory(message, attempts) {
  if (!identity(message) || !count(message.attempts) || !Array.isArray(attempts) || attempts.length >= 50 ||
      attempts.length !== message.attempts) return 'unconfirmed';
  const ids=new Set(), nums=new Set();
  for (const a of attempts) {
    if (!validId(a?.id) || ids.has(a.id) || !Number.isSafeInteger(a.attempt_number) || a.attempt_number<1 ||
        a.attempt_number>message.attempts || nums.has(a.attempt_number) ||
        a.tenant_id!==message.tenant_id || a.message_id!==message.id || a.message_ref!==message.message_ref ||
        a.trace_id!==message.trace_id || !ATTEMPT_STATES.includes(a.outcome) ||
        !timestamp(a.started_at) || !timestamp(a.completed_at) || Date.parse(a.completed_at)<Date.parse(a.started_at)) return 'unconfirmed';
    ids.add(a.id); nums.add(a.attempt_number);
  }
  if (message.status==='Queued' && message.attempts===0) return 'no-attempt-recorded';
  const latest=attempts.find(a=>a.attempt_number===message.attempts);
  if (!latest || latest.outcome!==message.status ||
      (message.status==='Delivered' && (!timestamp(message.delivered_at) ||
       (latest.workflow_instance_id||'')!==(message.workflow_instance_id||'')))) return 'unconfirmed';
  return 'internal-attempt-recorded';
}
export async function readFabricMessage(client,scope,id) {
  if (!scope || !validId(id)) fail();
  await requireSameActor(client,scope);
  const body=functionData(await client.functions.invoke('automationFabric',{action:'message',message_id:id}));
  if (body.saved!==true || !identity(body.message) || body.message.id!==id || body.message.tenant_id!==scope.tenantId ||
      !Array.isArray(body.attempts) || body.attempts.some(a=>a?.tenant_id!==scope.tenantId || a?.message_id!==id)) fail();
  await requireSameActor(client,scope);
  return body;
}
export async function confirmFabricPublish(client,scope,draft,eventType) {
  if (!scope || !validId(draft?.event_type_id) || eventType?.id!==draft.event_type_id ||
      eventType.status!=='Active' || !text(eventType.event_key,120) || !Number.isSafeInteger(Number(eventType.schema_version||1)) ||
      !draft.payload || typeof draft.payload!=='object' || Array.isArray(draft.payload) ||
      (draft.connector_id && !validId(draft.connector_id))) fail();
  const sourceRef=trimmed(draft.source_ref,200), occurredAt=trimmed(draft.occurred_at,40), connector=draft.connector_id||'';
  const key=await expectedKey(scope.tenantId,eventType.event_key,sourceRef,occurredAt);
  await requireSameActor(client,scope);
  const output=functionData(await client.functions.invoke('automationFabric',{action:'publishEvent',
    event_type_id:draft.event_type_id,payload:draft.payload,source_ref:sourceRef,occurred_at:occurredAt,
    connector_id:connector,max_attempts:draft.max_attempts}));
  const summary=output.message;
  if (output.saved!==true || !identity(summary) || summary.event_key!==eventType.event_key ||
      (output.status!==undefined && output.status!==summary.status) ||
      (output.deduplicated!==undefined && typeof output.deduplicated!=='boolean')) fail();
  const detail=await readFabricMessage(client,scope,summary.id), row=detail.message;
  if (row.message_ref!==summary.message_ref || row.trace_id!==summary.trace_id || row.event_key!==eventType.event_key ||
      row.status!==summary.status || row.direction!=='Inbound' || row.idempotency_key!==key ||
      row.event_schema_version!==Number(eventType.schema_version||1) ||
      (row.source_ref||'')!==sourceRef || (row.connector_id||'')!==connector ||
      (!output.deduplicated && row.published_by_id!==scope.id)) fail();
  await requireSameActor(client,scope);
  return {recordChecked:true,duplicate:output.deduplicated===true,status:row.status,
    messageRef:row.message_ref,traceId:row.trace_id,attemptEvidence:checkFabricAttemptHistory(row,detail.attempts),
    deliveryVerified:false,payloadEquivalenceVerified:false};
}

// INACTIVE staging policy. No active endpoint, storage, dispatch or authorization adapter.
// Trusted evidence must be supplied by separate authenticated server/transactional
// adapters, never by the request body. This deliberately does not duplicate the
// existing outbox reservation/consumption or provider-reconciliation engine.
type Data = Record<string, unknown>;
const obj = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
const text = (v: unknown, max: number, empty = false): v is string =>
  typeof v === 'string' && v === v.trim() && (empty || v.length > 0) && v.length <= max && !/\u0000/.test(v);
const line = (v: unknown, max: number, empty = false): v is string => text(v, max, empty) && !/[\r\n\x00-\x1f\x7f]/.test(v);
const email = (v: unknown): v is string =>
  line(v, 320) && /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(v);
const allowedKeys = (v: Data, keys: string[]) => Object.keys(v).every(k => keys.includes(k));
const answerKeys = ['Topic', 'When it started / how often', 'Exact error message', 'Already tried', 'Urgency', 'Contact for follow-up'];
const priorities = ['Low', 'Medium', 'High', 'Urgent'];

export function canonicalSupportIntent(value: unknown) {
  if (!obj(value) || !allowedKeys(value, ['kind','command_key','subject','description','module','priority','answers']) ||
      typeof value.kind !== 'string' || !['support_ticket','tech_support'].includes(value.kind) || !id(value.command_key) ||
      !line(value.subject,200) || !text(value.description,4000) || !line(value.module,120,true) ||
      typeof value.priority !== 'string' || !priorities.includes(value.priority)) return null;
  const answers = value.answers === undefined ? {} : value.answers;
  if (!obj(answers) || !allowedKeys(answers, answerKeys) ||
      Object.entries(answers).some(([k,v]) => !text(v,k === 'Contact for follow-up' ? 320 : 1000,true)) ||
      (value.kind === 'support_ticket' && Object.keys(answers).length !== 0) ||
      (answers.Urgency !== undefined && answers.Urgency !== value.priority)) return null;
  return {kind:value.kind,command_key:value.command_key,subject:value.subject,description:value.description,
    module:value.module,priority:value.priority,answers:Object.fromEntries(answerKeys.filter(k=>Object.hasOwn(answers,k)).map(k=>[k,answers[k]]))};
}

function activeActor(proof: unknown, grant: string): proof is Data & {id:string;tenant_id:string} {
  return obj(proof) && proof.source === 'authenticated-server' && proof.active === true &&
    proof.approved === true && proof[grant] === true && id(proof.id) && id(proof.tenant_id);
}

export async function supportIntentFingerprint(request: unknown, actor: unknown) {
  const intent = canonicalSupportIntent(request);
  if (!intent || !activeActor(actor,'support_grant_verified')) return null;
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([intent,actor.id,actor.tenant_id])));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}

// Produce ONLY an internal ticket-reference notification plan. No description,
// subject, answers, requester email/name or contact details leave the scoped store.
// Eligibility is NOT authorization to send; durable reservation and independent
// atomic consumption/current-grant recheck remain mandatory in the shared outbox.
export async function planSupportNotification(request: unknown, evidence: unknown) {
  const intent = canonicalSupportIntent(request);
  if (!intent || !obj(evidence)) return null;
  const {actor,ticket,route} = evidence;
  if (!activeActor(actor,'support_grant_verified') || !obj(ticket) || !obj(route) ||
      ticket.source !== 'independent-ticket-read' || !id(ticket.id) || ticket.tenant_id !== actor.tenant_id ||
      ticket.requester_id !== actor.id || ticket.command_key !== intent.command_key || ticket.status !== 'Open' ||
      ticket.fingerprint !== await supportIntentFingerprint(intent,actor) ||
      JSON.stringify(canonicalSupportIntent(ticket.intent)) !== JSON.stringify(intent) ||
      route.source !== 'verified-tenant-support-routing' || route.tenant_id !== actor.tenant_id ||
      route.active !== true || route.authorized !== true || route.reference_only !== true ||
      !id(route.id) || !email(route.email)) return null;
  return {ticket_id:ticket.id,tenant_id:actor.tenant_id,route_id:route.id,to:route.email,
    subject:'ComplianceHR support request',body:'A support request is available in your authorized support workspace. Reference: '+ticket.id,
    delivered:false as const,auto_retry:false as const,requires_atomic_dispatch:true as const};
}

const escapeHtml = (s: string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// Staff and recipient must be resolved by a fresh scoped server read; no caller
// supplied address, display name, attachment URI or unchecked header may be used.
export function planStaffBadgeEmail(request: unknown, evidence: unknown) {
  if (!obj(request) || !allowedKeys(request,['staff_id']) || !id(request.staff_id) || !obj(evidence)) return null;
  const {actor,staff} = evidence;
  if (!activeActor(actor,'hr_badge_grant_verified') || !obj(staff) || staff.source !== 'independent-staff-read' ||
      staff.id !== request.staff_id || staff.tenant_id !== actor.tenant_id || staff.active !== true ||
      staff.email_grant_verified !== true || !email(staff.email) || !line(staff.full_name,120) ||
      !line(staff.employee_number,120,true)) return null;
  return {staff_id:staff.id,tenant_id:actor.tenant_id,to:staff.email,
    subject:'Your name tag',
    html:'<p>Hi '+escapeHtml(staff.full_name)+',</p><p>Your name tag is attached. Employee ID: '+escapeHtml(staff.employee_number || 'pending')+'.</p>',
    filename:'Name Tag - '+staff.id+'.pdf',requires_server_generated_pdf:true as const,
    requires_atomic_dispatch:true as const,delivered:false as const,auto_retry:false as const};
}

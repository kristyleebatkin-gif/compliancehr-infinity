// Staged, pure policy only. NOT an active endpoint, outbox, provider or authorization adapter.
// Proofs must originate from authenticated server context, independent persisted reads,
// and a verified durable/atomic reservation implementation; never from request JSON.
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const time = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && Boolean(v.trim()) && v === v.trim() && v.length <= max;
const address = (v: unknown): v is string => typeof v === 'string' && v.length <= 320 && v === v.toLowerCase() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const deny = () => ({allowed:false as const,state:'withheld' as const,delivered:false as const,auto_retry:false as const});
type Intent = {action:'email-copy';command_key:string;subject:string;body:string;recipient_ids:string[]};
export function canonicalEmployeeEmailIntent(value: unknown): Intent | null {
  if (!obj(value) || !exact(value,['action','command_key','subject','body','recipient_ids']) ||
    value.action !== 'email-copy' || !id(value.command_key) || !text(value.subject,200) || !text(value.body,10000) ||
    !Array.isArray(value.recipient_ids) || value.recipient_ids.length < 1 || value.recipient_ids.length > 25 ||
    !value.recipient_ids.every(id) || new Set(value.recipient_ids).size !== value.recipient_ids.length) return null;
  return {action:'email-copy',command_key:value.command_key,subject:value.subject,body:value.body,recipient_ids:[...value.recipient_ids].sort()};
}
async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
// Only ordinary email-copy intents are considered, not replies/video/bulk automation.
export async function dispatchFingerprint(request: unknown, actorId: string, tenantId: string, recipientEmails: string[]) {
  const canonical=canonicalEmployeeEmailIntent(request);
  if(!canonical || !id(actorId) || !id(tenantId) || recipientEmails.length !== canonical.recipient_ids.length ||
    !recipientEmails.every(address) || new Set(recipientEmails).size !== recipientEmails.length) return null;
  return await digest([canonical,actorId,tenantId,recipientEmails]);
}
export async function evaluateEmployeeCommunicationDispatch(request: unknown, trusted: unknown, now: number) {
  const canonical = canonicalEmployeeEmailIntent(request);
  if (!canonical || !obj(trusted) || !time(now)) return deny();
  const {actor,recipients,primary,reservation} = trusted;
  if (!obj(actor) || actor.source !== 'authenticated-server' || actor.active !== true || actor.approved !== true ||
    actor.dispatch_grant_verified !== true || !id(actor.id) || !id(actor.tenant_id) ||
    !Array.isArray(recipients) || recipients.length !== canonical.recipient_ids.length) return deny();
  if (recipients.some(r=>!obj(r) || !id(r.id) || r.tenant_id !== actor.tenant_id || !address(r.email) ||
    r.active !== true || r.grant_verified !== true || r.source !== 'server-recipient-resolution')) return deny();
  const sorted = [...recipients].sort((a,b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if(!same(sorted.map(r=>r.id),canonical.recipient_ids) || new Set(sorted.map(r=>r.email)).size !== sorted.length) return deny();
  const emails=sorted.map(r=>r.email);
  if (!obj(primary) || primary.source !== 'independent-storage-read' || !id(primary.id) || primary.tenant_id !== actor.tenant_id ||
    primary.author_id !== actor.id || primary.command_key !== canonical.command_key || primary.action !== canonical.action ||
    primary.subject !== canonical.subject || primary.body !== canonical.body ||
    !same(primary.recipient_ids,canonical.recipient_ids) || !same(primary.recipient_emails,emails) ||
    !time(primary.persisted_at) || primary.persisted_at > now) return deny();
  const fingerprint=await dispatchFingerprint(canonical,actor.id,actor.tenant_id,emails);
  if (!fingerprint || !obj(reservation) || reservation.source !== 'verified-durable-atomic-reservation' ||
    reservation.state !== 'reserved' || reservation.consumed !== false || !id(reservation.id) ||
    reservation.actor_id !== actor.id || reservation.tenant_id !== actor.tenant_id ||
    reservation.command_key !== canonical.command_key || reservation.primary_id !== primary.id ||
    reservation.fingerprint !== fingerprint || !time(reservation.reserved_at) || !time(reservation.expires_at) ||
    reservation.reserved_at < primary.persisted_at || reservation.reserved_at > now ||
    reservation.expires_at <= now || reservation.expires_at - reservation.reserved_at > 300000) return deny();
  // Eligibility is not consumption, actual dispatch, delivery or distributed uniqueness.
  return {allowed:true as const,state:'eligible-for-controlled-dispatch' as const,delivered:false as const,auto_retry:false as const,primary_id:primary.id,reservation_id:reservation.id};
}
export function classifyEmployeeCommunicationProviderOutcome(proof: unknown) {
  const trusted=obj(proof) && proof.source === 'verified-provider-response';
  const state=trusted && proof.status === 'accepted' && id(proof.receipt_id) ? 'accepted' :
    trusted && proof.status === 'rejected' && proof.definitive === true ? 'rejected' : 'unknown';
  return {state,delivered:false as const,auto_retry:false as const};
}

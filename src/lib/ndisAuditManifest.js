import { AUDIT_PACK_SECTIONS } from './governanceFramework.js';
import { verifiedAuditRegisterCount } from './auditReviewSummary.js';

export const MANIFEST_LIMITATION = 'Internal NDIS evidence planning only. Recorded counts are not verification of practice-standard compliance, consent, evidence completeness, or auditor access. No identifiable records or files are exported. External auditor release remains blocked.';
export const MANIFEST_COLUMNS = [
  {key:'section',label:'Evidence domain'}, {key:'category',label:'Source register'},
  {key:'state',label:'Coverage status'}, {key:'count',label:'Scoped record count'},
];
export async function internalNdisAuditManifest(entities, scope, ensureScope, now = new Date()) {
  if (!scope || !ensureScope()) throw new Error('Review access cannot be verified.');
  const registers = [];
  for (const section of AUDIT_PACK_SECTIONS) {
    for (const source of section.sources) {
      if (!ensureScope()) throw new Error('Review access changed.');
      let count = null;
      try {
        count = await verifiedAuditRegisterCount(entities, scope, ensureScope, source.entity);
      } catch {
        if (!ensureScope()) throw new Error('Review access changed.');
      }
      registers.push({ section:section.key, category:source.label, state:count === null ? 'Unverified' : count === 0 ? 'No records' : 'Records present — evidence not verified', count });
    }
  }
  if (!ensureScope()) throw new Error('Review access changed.');
  // Payload includes all expected source categories, including zero and unavailable reads.
  const payload = {
    version:'1.0', generatedAt:now.toISOString(), classification:'INTERNAL — NOT FOR EXTERNAL AUDITOR RELEASE', limitation:MANIFEST_LIMITATION,
    registers, missingOrUnverified:registers.filter(row=>row.count === null || row.count === 0).map(({section,category,state})=>({section,category,state})),
  };
  if (!globalThis.crypto?.subtle) throw new Error('Manifest checksum unavailable.');
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const hash = await globalThis.crypto.subtle.digest('SHA-256',bytes);
  if (!ensureScope()) throw new Error('Review access changed.');
  return {payload,checksum:{algorithm:'SHA-256',encoding:'hex',input:'UTF-8 JSON.stringify(payload)',value:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''),limitation:'Integrity checksum only; not a digital signature or evidence attestation.'}};
}

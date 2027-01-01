// Inactive tenant backup validation candidate. This browser-side utility does
// not restore customer data, authorize a recovery, verify real backups/storage,
// or establish RTO/RPO achievement. A trusted server recovery workflow must
// prove manifest provenance, approval, atomic writes and independent receipts.
import { isSyntheticParticipantId } from './roleMatrix.js';

export const RECOVERY_SPECIFICATION = Object.freeze({
  rto_minutes: 60, // target, not observed or certified recovery time
  rpo_minutes: 15, // target, not observed or certified data-loss window
  recovery_owner_role: 'Provider Administrator',
  escalation_contacts: ['Provider Administrator', 'Compliance Administrator', 'Management'],
  covered_domains: [
    'AuditLog', 'ParticipantProfile', 'ParticipantDocument', 'StaffProfile',
    'EmployeeDocument', 'ChecklistDocument', 'CompanySafeDocument',
  ],
  recovery_steps: [
    '1. Obtain trusted, independent tenant authorization and isolate the affected workspace.',
    '2. Verify a supported immutable point-in-time snapshot and trusted manifest provenance.',
    '3. Validate content checksum, schema version, exact tenant and stable parent relationships.',
    '4. Review a restore plan before any server-side restorative write; never overwrite platform users or immutable audit history.',
    '5. Verify private storage grants and original file provenance without signing arbitrary caller references.',
    '6. Require atomic recovery/reconciliation, independent readback and immutable verified recovery receipts.',
  ],
});
const VERSION='2.0';
const SUPPORTED=new Set(RECOVERY_SPECIFICATION.covered_domains);
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const id=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=256;
const denied=()=>new Error('Backup manifest contains invalid or unverified data.');
const tenant=v=>id(v)&&v!=='shared';
const exactTenant=(r,t)=>r.tenant_id===t&&(!own(r,'data')||r.data===null||(plain(r.data)&&(!own(r.data,'tenant_id')||r.data.tenant_id===t)));
const protectedKey=k=>['__proto__','prototype','constructor'].includes(k);

// JSON-only content. Canonical key ordering makes hashes deterministic while
// preserving arrays and the actual values, unlike the old ID/timestamp digest.
function canonical(value,depth=0){
  if(depth>50)throw denied();
  if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
  if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
  if(Array.isArray(value)){
    if(Object.keys(value).length!==value.length||Object.keys(value).some((key,index)=>key!==String(index)))throw denied();
    return '['+value.map(v=>canonical(v,depth+1)).join(',')+']';
  }
  if(!plain(value))throw denied();
  const keys=Object.keys(value).sort();
  if(keys.some(protectedKey))throw denied();
  return '{'+keys.map(k=>JSON.stringify(k)+':'+canonical(value[k],depth+1)).join(',')+'}';
}

export async function computeManifestChecksum(content){
  const bytes=new TextEncoder().encode(canonical(content));
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return 'sha256-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

function validatePayload(payload,targetTenant){
  if(!plain(payload)||!tenant(targetTenant)||!Object.keys(payload).length)throw denied();
  const counts={};
  for(const [name,rows] of Object.entries(payload)){
    if(!SUPPORTED.has(name)||!Array.isArray(rows)||rows.length>10000)throw denied();
    const seen=new Set();
    for(const row of rows){
      if(!plain(row)||!id(row.id)||seen.has(row.id)||!exactTenant(row,targetTenant))throw denied();
      seen.add(row.id);
    }
    counts[name]=rows.length;
  }
  const people=new Set((payload.ParticipantProfile||[]).map(r=>r.id));
  const employees=new Set((payload.StaffProfile||[]).map(r=>r.id));
  for(const row of payload.ParticipantDocument||[]){
    if(!id(row.participant_id)||isSyntheticParticipantId(row.participant_id)||!people.has(row.participant_id))throw new Error('Backup participant document parent is unresolved.');
  }
  for(const row of payload.EmployeeDocument||[]){
    if(!id(row.employee_id)||!employees.has(row.employee_id))throw new Error('Backup employee document parent is unresolved.');
  }
  // Ensure all fields are JSON-safe even when a valid tenant/id is present.
  canonical(payload);
  return counts;
}

const CORE_KEYS=['version','created_at','created_by','tenant_id','rto_minutes','rpo_minutes','recovery_owner','counts','payload'];
function validateMetadata(core){
  if(!plain(core)||Object.keys(core).length!==CORE_KEYS.length||CORE_KEYS.some(k=>!own(core,k))||
    core.version!==VERSION||!tenant(core.tenant_id)||!id(core.created_by)||
    typeof core.created_at!=='string'||!Number.isFinite(Date.parse(core.created_at))||
    new Date(core.created_at).toISOString()!==core.created_at||
    core.rto_minutes!==RECOVERY_SPECIFICATION.rto_minutes||core.rpo_minutes!==RECOVERY_SPECIFICATION.rpo_minutes||
    core.recovery_owner!==RECOVERY_SPECIFICATION.recovery_owner_role||!plain(core.counts))throw denied();
}

export async function createBackupManifest(recordsByEntity={},metadata={}){
  const payload=structuredClone(recordsByEntity);
  const targetTenant=metadata.tenant_id;
  const counts=validatePayload(payload,targetTenant);
  const core={
    version:VERSION,
    created_at:metadata.created_at??new Date().toISOString(),
    created_by:metadata.created_by??'Unverified manifest author',
    tenant_id:targetTenant,
    rto_minutes:RECOVERY_SPECIFICATION.rto_minutes,
    rpo_minutes:RECOVERY_SPECIFICATION.rpo_minutes,
    recovery_owner:RECOVERY_SPECIFICATION.recovery_owner_role,
    counts,payload,
  };
  validateMetadata(core);
  return {...core,checksum:await computeManifestChecksum(core)};
}

// A matching checksum is not signature/provenance, authorization, completeness,
// a file grant, a transaction or a recovery receipt. This function intentionally
// never invokes the supplied legacy target store, regardless of its capabilities.
export async function verifyAndRestoreBackup(manifest,_targetStore,options={}){
  const expectedTenant=options.expectedTenantId;
  if(!plain(manifest)||manifest.version!==VERSION||!tenant(expectedTenant)||
    manifest.tenant_id!==expectedTenant||typeof manifest.checksum!=='string')throw denied();
  // Capture one content snapshot before awaiting the digest.
  const {checksum,...core}=structuredClone(manifest);
  validateMetadata(core);
  if(core.tenant_id!==expectedTenant)throw denied();
  if(await computeManifestChecksum(core)!==checksum)throw new Error('Backup checksum mismatch.');
  const proposedCounts=validatePayload(core.payload,expectedTenant);
  if(canonical(proposedCounts)!==canonical(core.counts))throw new Error('Backup manifest counts do not match its content.');
  return {
    verified:false,
    validationPassed:true,
    checksumMatched:true,
    restorePerformed:false,
    proposedCounts,
    status:'Validation only — no restore is authorized or performed.',
  };
}

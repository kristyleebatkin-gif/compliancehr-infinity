// INACTIVE policy candidate shared by future email attachment and transcription
// adapters. Does not sign, fetch, transcribe or send. Proofs must be constructed
// by independent authenticated server/storage/grant adapters, not caller data.
// Activation requires approved release and supported native storage semantics.
type Data=Record<string,unknown>;
const obj=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const exact=(v:Data,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const internal=(v:unknown):v is string=>typeof v==='string'&&v.length<=2048&&/^(?:private:\/\/|private\/)[A-Za-z0-9_./-]+$/.test(v)&&!v.split('/').some(part=>part==='.'||part==='..');
const safeTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const email=(v:unknown):v is string=>typeof v==='string'&&v.length<=320&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v)&&v===v.toLowerCase();
const deny=()=>({allowed:false as const,state:'withheld' as const,sign:false as const,dispatch:false as const});
export function canonicalFileUseIntent(value:unknown) {
 if(!obj(value)||!exact(value,['purpose','record_id','upload_id','command_key','recipient_ids'])||
  (value.purpose!=='email-attachment'&&value.purpose!=='meeting-transcription')||
  !id(value.record_id)||!id(value.upload_id)||!id(value.command_key)||!Array.isArray(value.recipient_ids)||
  !value.recipient_ids.every(id)||new Set(value.recipient_ids).size!==value.recipient_ids.length||
  (value.purpose==='email-attachment'&&(value.recipient_ids.length<1||value.recipient_ids.length>25))||
  (value.purpose==='meeting-transcription'&&value.recipient_ids.length!==0))return null;
 return {purpose:value.purpose,record_id:value.record_id,upload_id:value.upload_id,command_key:value.command_key,recipient_ids:[...value.recipient_ids].sort()};
}
const filename=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=180&&v===v.trim()&&!/[\x00-\x1f\x7f/\\]/.test(v)&&v!=='.'&&v!=='..';
export function canonicalFileUseSnapshot(request:unknown,value:unknown) {
 const intent=canonicalFileUseIntent(request);
 if(!intent||!obj(value)||!exact(value,['file_uri','filename','content_sha256','processor_id','processor_account_id','processor_config_version','destinations'])||
   !internal(value.file_uri)||!filename(value.filename)||!sha(value.content_sha256)||!id(value.processor_id)||
   !id(value.processor_account_id)||!id(value.processor_config_version)||!Array.isArray(value.destinations)||
   value.destinations.length!==intent.recipient_ids.length||
   value.destinations.some(d=>!obj(d)||!exact(d,['id','email'])||!id(d.id)||!email(d.email)))return null;
 const destinations=[...value.destinations].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(d=>({id:d.id,email:d.email}));
 if(!same(destinations.map(d=>d.id),intent.recipient_ids)||new Set(destinations.map(d=>d.email)).size!==destinations.length)return null;
 return {file_uri:value.file_uri,filename:value.filename,content_sha256:value.content_sha256,processor_id:value.processor_id,
   processor_account_id:value.processor_account_id,processor_config_version:value.processor_config_version,destinations};
}
export async function fileUseFingerprint(request:unknown,actorId:unknown,tenantId:unknown,snapshot:unknown) {
 const intent=canonicalFileUseIntent(request);
 const canonical=canonicalFileUseSnapshot(request,snapshot);
 if(!intent||!id(actorId)||!id(tenantId)||!canonical)return null;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([intent,actorId,tenantId,canonical])));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function planVerifiedPrivateFileUse(request:unknown,evidence:unknown,now:number) {
 const intent=canonicalFileUseIntent(request);
 if(!intent||!obj(evidence)||!safeTime(now))return deny();
 const {actor,upload,binding,grants,processor}=evidence;
 if(!obj(actor)||actor.source!=='authenticated-server'||actor.active!==true||actor.approved!==true||actor.file_use_grant_verified!==true||
   !id(actor.id)||!id(actor.tenant_id))return deny();
 if(!obj(upload)||upload.source!=='verified-immutable-server-upload'||upload.id!==intent.upload_id||upload.owner_id!==actor.id||
   upload.tenant_id!==actor.tenant_id||upload.purpose!==intent.purpose||upload.revoked!==false||
   upload.storage_acl_verified!==true||!internal(upload.file_uri)||!filename(upload.filename)||!sha(upload.sha256)||!safeTime(upload.created_at)||upload.created_at>now)return deny();
 if(!obj(binding)||binding.source!=='independent-persisted-intent-read'||binding.id!==intent.record_id||
   binding.upload_id!==upload.id||binding.owner_id!==actor.id||binding.tenant_id!==actor.tenant_id||
   binding.purpose!==intent.purpose||binding.command_key!==intent.command_key||binding.file_uri!==upload.file_uri||
   binding.content_sha256!==upload.sha256||binding.filename!==upload.filename||!same(binding.recipient_ids,intent.recipient_ids)||
   binding.revoked!==false||!safeTime(binding.persisted_at)||binding.persisted_at<upload.created_at||binding.persisted_at>now)return deny();
 if(!obj(processor)||processor.source!=='verified-tenant-processor-grant'||processor.tenant_id!==actor.tenant_id||
   processor.purpose!==intent.purpose||processor.active!==true||processor.authorization_verified!==true||!id(processor.id)||!id(processor.account_id)||!id(processor.config_version))return deny();
 let destinations:{id:string;email:string}[]=[];
 if(intent.purpose==='meeting-transcription'){
   if(binding.recording_consent_verified!==true||binding.transcription_authorized!==true||!Array.isArray(grants)||grants.length!==0)return deny();
 }else{
   if(!Array.isArray(grants)||grants.length!==intent.recipient_ids.length||grants.some(g=>!obj(g)||g.source!=='verified-current-recipient-grant'||
      !id(g.id)||g.tenant_id!==actor.tenant_id||g.record_id!==binding.id||g.upload_id!==upload.id||g.purpose!==intent.purpose||
      g.active!==true||g.authorized!==true||!email(g.email)))return deny();
   const sorted=[...grants].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
   if(!same(sorted.map(g=>g.id),intent.recipient_ids)||new Set(sorted.map(g=>g.email)).size!==sorted.length)return deny();
   destinations=sorted.map(g=>({id:g.id,email:g.email}));
 }
 const snapshot=canonicalFileUseSnapshot(intent,{file_uri:upload.file_uri,filename:upload.filename,content_sha256:upload.sha256,
   processor_id:processor.id,processor_account_id:processor.account_id,processor_config_version:processor.config_version,destinations});
 const persisted=canonicalFileUseSnapshot(intent,binding.destination_snapshot);
 if(!snapshot||!persisted||!same(snapshot,persisted))return deny();
 const fingerprint=await fileUseFingerprint(intent,actor.id,actor.tenant_id,snapshot);
 if(!fingerprint||binding.fingerprint!==fingerprint)return deny();
 // Even this positive candidate is a plan only, not permission to sign.
 // Integrate with existing atomic reservation/consumption and recheck all grants
 // at signing + dispatch. No new storage or provider adapter is implied.
 return {allowed:true as const,state:'eligible-for-controlled-file-use' as const,sign:false as const,dispatch:false as const,
  snapshot,fingerprint,expires_in:300,
  requires_atomic_consumption:true as const,requires_fresh_grants:true as const,delivery_confirmed:false as const};
}

import { actorScope, validId } from './workflowUiReceipts.js';

// Never infer private-object permissions from a record containing a URL/URI.
// Detect references only to label the view; do not disclose, fetch or sign them.
const FILE_FIELDS = ['file_uri','signed_form_uri','supporting_evidence_uri','evidence_uri','submitted_document_url','checklist_file_uri','report_file_uri','fileUri','file_url','signed_form_url','official_url','source_document_url'];
export const hasStoredFileReference = doc => !!doc && FILE_FIELDS.some(key=>Object.hasOwn(doc,key)&&doc[key]!=null&&doc[key]!=='');
export function participantVaultIdentity(user, supplied) {
  const actor=actorScope(user);
  if(!actor)return null;
  if(user.role==='Participant'){
    const top=user.personal_participant_profile_id,nested=user.data?.personal_participant_profile_id;
    if(top&&nested&&top!==nested)return null;
    const id=top||nested;
    if(!validId(id)||(supplied&&(supplied.id!==id||supplied.tenant_id!==actor.tenantId)))return null;
    return {id,tenant_id:actor.tenantId};
  }
  // Only pass through exact identity. ParticipantRecordSource performs fresh role
  // and record-grant checks before listing or opening any data.
  return validId(supplied?.id)&&supplied.tenant_id===actor.tenantId?{id:supplied.id,tenant_id:actor.tenantId}:null;
}

// Root participant accounts must never mount the legacy staff/business vault.
// A requested identifier must be the exact current personal participant link.
export function participantVaultRoute(user,{profile,profileKind,participantId,employeeId}={}){
  if(user?.role!=='Participant')return null;
  if(profileKind==='staff'||employeeId|| (profileKind&&profileKind!=='participant'))return {allowed:false};
  const identity=participantVaultIdentity(user,profile);
  if(!identity||(participantId&&participantId!==identity.id))return {allowed:false};
  return {allowed:true,profile:profile||participantId?identity:undefined};
}

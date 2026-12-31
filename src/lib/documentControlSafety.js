const DOCUMENT_MANAGERS = new Set(['admin','Provider Administrator','Compliance Manager','Compliance Administrator','Management','Quality & Improvement Manager']);
export function documentControlScope(user) {
  const top=user?.tenant_id,nested=user?.data?.tenant_id,tenantId=top||nested;
  if (!user?.id || !tenantId || (top&&nested&&top!==nested) || user.account_status!=='Active' || user.access_approved!==true ||
      user.platform_access_scope==='metadata_owner' || user.data?.platform_access_scope==='metadata_owner')return null;
  return {id:user.id,tenantId,role:user.role,canManage:DOCUMENT_MANAGERS.has(user.role)};
}
export const sameDocumentScope=(a,b)=>Boolean(a&&b&&a.id===b.id&&a.tenantId===b.tenantId&&a.role===b.role);
export const canEditDocumentDraft = record => !record || record.status === 'Draft';
export function countVersionAcknowledgements(document, rows, tenantId) {
  if (!Array.isArray(rows) || !tenantId || !document?.id || !document.version || document.tenant_id !== tenantId) return null;
  const ids = new Set([document.id,document.document_id].filter(Boolean));
  return new Set(rows.filter(row=>row.tenant_id===tenantId && ids.has(row.policy_id) &&
    row.policy_version===document.version && typeof row.staff_user_id==='string' && row.staff_user_id.trim() &&
    typeof row.acknowledged_date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(row.acknowledged_date))
    .map(row=>row.staff_user_id)).size;
}
const CONTENT_FIELDS=['title','document_id','version','document_category','business_unit','owner','review_date','change_summary','file_url','notes'];
export function documentDraftPayload(form,record) {
  if (!canEditDocumentDraft(record)) throw new Error('This version is locked in the document editor.');
  const payload=Object.fromEntries(CONTENT_FIELDS.filter(key=>Object.prototype.hasOwnProperty.call(form,key)).map(key=>[key,form[key]]));
  if (record) {delete payload.document_id;delete payload.version;}
  else payload.status='Draft';
  if (!payload.review_date) delete payload.review_date;
  return payload;
}

const PROTECTED_FIELDS=['tenant_id','status','approved_by','approval_date','superseded_version','audit_consent','created_date','created_by'];
const SNAPSHOT_FIELDS=[...CONTENT_FIELDS,...PROTECTED_FIELDS];
const validText=value=>typeof value==='string'&&Boolean(value.trim());
const validStamp=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const valueOf=(row,key)=>row?.[key]??'';
const sameFields=(a,b,fields)=>fields.every(key=>valueOf(a,key)===valueOf(b,key));
function rejectDraft(message='The document version changed or is unavailable. Refresh the register before retrying.') {throw new Error(message);}
function validDraft(row,scope) {
  return !!row&&validText(row.id)&&row.tenant_id===scope.tenantId&&row.status==='Draft'&&validText(row.title)&&
    validText(row.document_id)&&validText(row.version)&&validStamp(row.updated_date);
}
async function requireManager(client,scope) {
  if (!scope?.canManage || !sameDocumentScope(scope,documentControlScope(await client.auth.me()))) rejectDraft('Verified document manager access is required.');
}
export class DocumentWriteUncertain extends Error {
  constructor() {super('A document write may have been recorded, but its exact persisted version could not be verified. Do not repeat it; independently reconcile the register first.');this.name='DocumentWriteUncertain';}
}
async function readVisibleDocumentIdMatches(entity,scope,documentId,expectedCount) {
  const query={tenant_id:scope.tenantId,document_id:documentId};
  const count=await entity.count(query);
  const list=await entity.filter(query,{limit:2});
  const items=Array.isArray(list)?list:list?.items;
  if(count!==expectedCount||!Array.isArray(items)||items.length!==expectedCount||list?.error||
    (list?.has_more!==undefined&&list.has_more!==false)||
    (list?.next_cursor!=null&&list.next_cursor!=='')||
    items.some(row=>!validText(row?.id)||row.tenant_id!==scope.tenantId||row.document_id!==documentId)||
    new Set(items.map(row=>row.id)).size!==items.length)rejectDraft('The visible document-ID check was conflicting or unavailable.');
  return items;
}
// These checks are client-side evidence boundaries, not atomic compare-and-swap,
// native permissions, global uniqueness, immutable storage or a durable retry lock.
export async function confirmDocumentDraft(client,scope,record,form,{review=false}={}) {
  let attempted=false;
  try {
    await requireManager(client,scope);
    const entity=client.entities.DocumentControl;
    let expected, rowId, previous, payload;
    if(record) {
      if(!validDraft(record,scope))rejectDraft();
      if(!review&&(!validText(form?.title)||!validText(form?.document_id)))rejectDraft('A document title and document ID are required.');
      previous=await entity.get(record.id);
      if(!validDraft(previous,scope)||previous.id!==record.id||previous.updated_date!==record.updated_date||
        !sameFields(previous,record,SNAPSHOT_FIELDS))rejectDraft();
      payload=review?{status:'Review'}:documentDraftPayload(form,record);
      expected={...previous,...payload};rowId=record.id;
    } else {
      if(review||!validText(form?.title)||!validText(form?.document_id)||!validText(form?.version))rejectDraft('A document title, ID and version are required.');
      payload={...documentDraftPayload(form,null),document_id:form.document_id.trim(),version:form.version.trim(),tenant_id:scope.tenantId};
      // A zero count and empty list are only no visible duplicate, not native uniqueness.
      await readVisibleDocumentIdMatches(entity,scope,payload.document_id,0);
      expected={...payload};
    }
    await requireManager(client,scope);
    attempted=true;
    if(record) {
      const result=await entity.update(rowId,payload);
      if(result===false||(result?.id&&result.id!==rowId))rejectDraft();
    } else {
      const created=await entity.create(payload);
      if(!validText(created?.id))rejectDraft();
      rowId=created.id;
    }
    await requireManager(client,scope);
    const saved=await entity.get(rowId);
    if(!saved||saved.id!==rowId||saved.tenant_id!==scope.tenantId||!validStamp(saved.updated_date)||
      (previous&&Date.parse(saved.updated_date)<Date.parse(previous.updated_date)))rejectDraft();
    const fields=previous?SNAPSHOT_FIELDS:[...Object.keys(payload),'approved_by','approval_date','superseded_version'];
    if(!sameFields(saved,expected,fields))rejectDraft();
    if(!record) {
      await requireManager(client,scope);
      const matches=await readVisibleDocumentIdMatches(entity,scope,payload.document_id,1);
      if(matches[0].id!==rowId||!sameFields(matches[0],expected,fields))rejectDraft();
    }
    await requireManager(client,scope);
    return saved;
  } catch(error) {
    if(attempted)throw new DocumentWriteUncertain();
    throw error;
  }
}

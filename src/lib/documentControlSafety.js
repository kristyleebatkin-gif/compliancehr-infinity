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

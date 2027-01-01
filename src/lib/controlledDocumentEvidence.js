// Display and export only values present in the supplied record. A display label
// is not proof of native authorization, approval, filing, or regulatory compliance.
export const NOT_RECORDED = 'Not recorded';
const text = value => {
  if (typeof value === 'string') return value.trim() ? value : '';
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return String(value);
  if (value && typeof value === 'object') {
    try { return JSON.stringify(value) || ''; } catch { return ''; }
  }
  return '';
};
const first = (...values) => values.map(text).find(Boolean) || NOT_RECORDED;
const list = value => Array.isArray(value) ? value.map(text).filter(Boolean) : [];
const field = (key,label,...values) => ({key,label,value:first(...values)});
export function buildControlledRecordFromDoc(input = {}) {
  const doc = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const title = first(doc.title,doc.document_name,doc.documentName,doc.name,doc.form_title,doc.form_type,doc.file_name,doc.document_type,doc.module_title,doc.consent_type,'Untitled document');
  const documentNumber = first(doc.documentNumber,doc.docNumber,doc.document_id,doc.code,doc.certificate_number);
  const recordId = first(doc.recordId,doc.id);
  const category = first(doc.category,doc.document_category,doc.document_type,doc.itemType,doc.library);
  const person = first(doc.personName,doc.person_name,doc.participant_name,doc.employee_name,doc.staff_name,doc.recipient_name);
  const createdDate = first(doc.createdDate,doc.issue_date,doc.uploaded_date,doc.submitted_date,doc.created_date);
  const reviewDate = first(doc.nextReviewDate,doc.next_review,doc.review_date);
  const expiryDate = first(doc.expiry_date,doc.expiryDate,doc.consent_end_date);
  const body = first(doc.fullBodyText,doc.content,doc.description,doc.document_summary,doc.submission_summary,doc.consent_description,doc.notes);
  const mainFields = Array.isArray(doc.mainFields) && doc.mainFields.length
    ? doc.mainFields.filter(f=>f&&typeof f==='object'&&!Array.isArray(f)).map((f,i)=>field(first(f.key,String(i)),first(f.label,f.key,'Field'),f.value))
    : [
        field('title','Document / record title',title),
        field('category','Recorded category / type',category),
        field('person','Related participant / staff / subject',person),
        field('status','Recorded status',doc.status),
        field('created','Recorded issue / created date',createdDate),
        field('nextReview','Next review date',reviewDate),
        field('expiry','Expiry date',expiryDate),
        field('summary','Recorded content',body),
        ...(doc.jurisdiction ? [field('jurisdiction','Jurisdiction',doc.jurisdiction)] : []),
        ...(doc.information_authorised ? [field('information','Information authorised',doc.information_authorised)] : [])
      ];
  return {
    id:recordId, documentName:title, documentNumber, recordId,
    versionNumber:first(doc.versionNumber,doc.version), status:first(doc.status),
    module:first(doc.module), category, owner:first(doc.owner,doc.responsible_staff),
    department:first(doc.department), createdDate,
    modifiedDate:first(doc.modifiedDate,doc.updated_date,doc.modified_date),
    lastReviewDate:first(doc.lastReviewDate,doc.reviewed_date),
    nextReviewDate:reviewDate, expiryDate,
    reviewFrequency:first(doc.reviewFrequency,doc.review_schedule),
    approvedBy:first(doc.approvedBy,doc.approved_by),
    approvalDate:first(doc.approvalDate,doc.approval_date),
    purpose:first(doc.purpose), scope:first(doc.scope),
    relatedDocuments:list(doc.relatedDocuments), mainFields, fullBodyText:body,
    evidenceItems:list(doc.evidenceItems), actionsItems:list(doc.actionsItems),
    reviewer:first(doc.reviewer), reviewOutcome:first(doc.reviewOutcome,doc.review_outcome),
    reviewNotes:first(doc.reviewNotes,doc.review_notes), approvalNotes:first(doc.approvalNotes,doc.approval_notes)
  };
}
export const escapeDocumentHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const spreadsheetDocumentText = value => {
  const val=String(value ?? '');
  return (/^[\s\u0000-\u001f]*[=+@-]/.test(val)||/^[\t\r\n]/.test(val)) ? "'"+val : val;
};

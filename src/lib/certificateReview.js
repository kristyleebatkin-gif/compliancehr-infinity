export const CERTIFICATE_REVIEW_ROLES = ['admin', 'Provider Administrator', 'Compliance Manager'];
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
export function certificateReviewPayload(form, staff, reviewer, declaration, evidence, original, today) {
  if (!CERTIFICATE_REVIEW_ROLES.includes(reviewer?.role) || !reviewer.id) throw new Error('An authorised certificate reviewer is required.');
  if (!staff?.id || !staff.full_name || staff.id !== form.staff_id || !form.module_title?.trim()) throw new Error('Select an employee profile and enter the module.');
  if (!['Pending Verification', 'Current', 'Expiring Soon', 'Expired', 'Revoked'].includes(form.status)) throw new Error('Select a valid status.');
  const base = {
    staff_id: staff.id, staff_name: staff.full_name, module_title: form.module_title.trim(), status: form.status,
    ...(original?.training_module_id ? { training_module_id: original.training_module_id } : {}),
  };
  if (form.status === 'Pending Verification') {
    if (original && original.status !== 'Pending Verification') throw new Error('Existing issued records must retain their evidence; use the documented review or revocation process.');
    return { ...base, notes: original?.notes || 'Pending independent verification. No certificate issued.' };
  }
  if (!declaration || typeof evidence !== 'string' || evidence.trim().length < 5) throw new Error('Record the independently reviewed evidence or revocation reason and confirm the declaration.');
  if (staff.linked_user_id === reviewer.id || (!!staff.email && staff.email.toLowerCase() === reviewer.email?.toLowerCase())) throw new Error('A different authorised reviewer must review your own certificate.');
  if (form.status === 'Revoked') {
    if (!original?.id) throw new Error('Only an existing record can be revoked.');
    return { status: 'Revoked', notes: [original.notes, `Revocation recorded by ${reviewer.full_name || reviewer.email || reviewer.id} (${reviewer.id}) on ${today}: ${evidence.trim()}`].filter(Boolean).join('\n') };
  }
  if (!staff.linked_user_id && !staff.email) throw new Error('Link the employee identity before recording independently verified evidence.');
  if (!form.certificate_number?.trim() || !form.issued_by?.trim() || !isDate(form.issue_date) || !isDate(form.expiry_date) || form.expiry_date < form.issue_date || form.issue_date > today) throw new Error('Enter the actual certificate number, issuer, issue date and valid expiry date.');
  const days = (Date.parse(form.expiry_date) - Date.parse(today)) / 86400000;
  const expected = days < 0 ? 'Expired' : days <= 30 ? 'Expiring Soon' : 'Current';
  if (form.status !== expected) throw new Error(`The expiry date corresponds to ${expected}. Select that status.`);
  if (form.score !== '' && form.score != null && (!Number.isFinite(Number(form.score)) || Number(form.score) < 0 || Number(form.score) > 100)) throw new Error('Score must be between 0 and 100, or blank if not applicable.');
  return { ...base, certificate_number: form.certificate_number.trim(), issued_by: form.issued_by.trim(), issue_date: form.issue_date, expiry_date: form.expiry_date, ...(form.score !== '' && form.score != null ? { score: Number(form.score) } : {}), notes: [original?.notes, `Independent evidence review recorded by ${reviewer.full_name || reviewer.email || reviewer.id} (${reviewer.id}) on ${today}: ${evidence.trim()}`].filter(Boolean).join('\n') };
}

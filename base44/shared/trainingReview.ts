// Only a pending request can be created by a learner. No authoritative score,
// certificate number, completion, issuer, issue/expiry date or attachment is accepted.
export async function requestTrainingReview(entities: any, user: any, values: any) {
  if (!user?.id || !user?.email || !values || !/^LMS-(?:[1-9]|[1-4][0-9]|50)$/.test(values.training_module_id || '') || typeof values.module_title !== 'string' || !values.module_title.trim() || values.module_title.length > 200 || typeof values.practice_score !== 'number' || !Number.isFinite(values.practice_score) || values.practice_score < 0 || values.practice_score > 100) throw new Error('Invalid practice review request.');
  const profiles = await entities.StaffProfile.filter({ linked_user_id: user.id }, { limit: 2 });
  if (!Array.isArray(profiles.items) || profiles.items.length > 1 || profiles.next_cursor || profiles.has_more) throw new Error('One unique linked employee profile is required.');
  let staff = profiles.items[0];
  if (!staff && user.role === 'Employee') {
    const legacy = await entities.StaffProfile.filter({ email: user.email }, { limit: 2 });
    if (!Array.isArray(legacy.items) || legacy.items.length !== 1 || legacy.has_more || legacy.next_cursor || (legacy.items[0].linked_user_id && legacy.items[0].linked_user_id !== user.id)) throw new Error('Ask an administrator to link one employee profile.');
    staff = legacy.items[0];
  }
  if (!staff?.id || !staff.full_name) throw new Error('One unique linked employee profile is required.');
  const existing = await entities.Certificate.filter({ staff_id: staff.id, training_module_id: values.training_module_id, status: 'Pending Verification' }, { limit: 2 });
  if (!Array.isArray(existing.items) || existing.items.length > 1 || existing.next_cursor || existing.has_more) throw new Error('Pending review records require reconciliation.');
  const record = existing.items[0] || await entities.Certificate.create({
    staff_id: staff.id, staff_name: staff.full_name, training_module_id: values.training_module_id,
    module_title: values.module_title.trim(), status: 'Pending Verification',
    notes: `Learner requested practical review. Learner-reported practice quiz result: ${values.practice_score}%. Not independently verified. No practical competency or certificate issued.`,
  });
  if (!record?.id || record.status !== 'Pending Verification' || record.staff_id !== staff.id || record.training_module_id !== values.training_module_id) throw new Error('Review request not confirmed.');
  return record;
}

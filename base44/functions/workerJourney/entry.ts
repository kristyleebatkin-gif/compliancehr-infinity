import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { hasApprovedAccess } from '../../shared/appAccess.ts';
import { employeeRosterIdentity, employeeDocumentScope } from '../../shared/employeeAccess.ts';
import { buildWorkerJourney } from '../../shared/workerJourney.ts';

const NOT_STAFF = ['Participant', 'Guest', 'Volunteer', 'Auditor'];

// Read only. A person can only ever see their own checklist: nothing in the request selects whose it is.
async function everything(entity: any, query: any, fields: string[]) {
  const rows: any[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await entity.filter(query, { limit: 200, fields, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(result?.items)) throw new Error('Records could not be read.');
    rows.push(...result.items);
    if (!result.has_more) return rows;
    cursor = result.next_cursor;
  }
  throw new Error('Too many records to check.');
}

export default perBusiness(async function (req: Request) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 });
    if (!hasApprovedAccess(user) || NOT_STAFF.includes(user.role)) return Response.json({ error: 'Approved staff access is required.' }, { status: 403 });
    let staff;
    try { staff = await employeeRosterIdentity(base44, user); } catch (error: any) { return Response.json({ error: error.message }, { status: 409 }); }
    const entities = base44.asServiceRole.entities;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane' }).format(new Date());
    const [profile, documents, certificates, completions, modules, buddyShifts, unconfirmed, goals, reviews, contracts, descriptions, tasks] = await Promise.all([
      entities.StaffProfile.get(staff.id),
      everything(entities.EmployeeDocument, employeeDocumentScope(staff, user), ['title', 'document_type', 'expiry_date', 'status']),
      everything(entities.Certificate, { staff_id: staff.id }, ['module_title', 'expiry_date', 'status', 'training_module_id']),
      everything(entities.TrainingCompletion, { $or: [{ learner_id: user.id }, { employee_id: staff.id }] }, ['module_title', 'expiry_date', 'status', 'training_module_id']),
      everything(entities.TrainingModule, { category: 'Mandatory', status: 'Active' }, ['title']),
      entities.BuddyShift.count({ staff_id: staff.id }),
      entities.Shift.count({ employee_name: staff.full_name, status: 'Scheduled', staff_confirmation: 'Pending Confirmation', date: { $gte: today } }),
      entities.StaffGoal.count({ staff_email: user.email, status: 'In Progress' }),
      entities.EmployeePerformanceAppraisal.filter({ staff_profile_id: staff.id, archived: { $ne: true }, status: { $nin: ['Completed', 'Cancelled'] } }, { sort: 'scheduled_review_date', limit: 1, fields: ['scheduled_review_date'] }),
      entities.EmployeeEmploymentContract.count({ staff_profile_id: staff.id, archived: { $ne: true }, contract_status: { $in: ['Signed', 'Active'] } }),
      entities.EmployeePositionDescription.count({ staff_profile_id: staff.id, archived: { $ne: true }, status: 'Acknowledged' }),
      entities.TodoTask.count({ archived: { $ne: true }, status: { $nin: ['Completed', 'Finalised'] }, $or: [{ assigned_email: user.email }, { responsible_emails: user.email }, { assigned_to: staff.full_name }, { responsible: staff.full_name }] }),
    ]);
    const steps = buildWorkerJourney({ profile, documents, certificates, completions, modules, buddyShifts, unconfirmed, goals, contracts, descriptions, tasks, review: reviews.items?.[0] || null }, today);
    return Response.json({ ok: true, steps });
  } catch (error) {
    console.error('workerJourney failed', error);
    return Response.json({ error: 'Your checklist could not be loaded. Try again.' }, { status: 500 });
  }
});

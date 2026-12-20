import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

import { requireEmployee, employeeRosterIdentity, employeeDocumentScope } from '../../shared/employeeAccess.ts';
const TYPES = ['Resume', 'Contract', 'Police Check', 'Blue Card', 'First Aid Certificate', 'CPR Certificate', 'NDIS Worker Screening', "Driver's License", 'Qualifications', 'Reference Check', 'Staff Badge', 'Other'];
export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await requireEmployee(base44);
    const text = await req.text();
    if (text.length > 16000) throw new Error('Record is too large.');
    const { action, view, values = {}, cursor, id } = JSON.parse(text);
    if (cursor != null && (typeof cursor !== 'string' || cursor.length > 4000)) throw new Error('Invalid page.');
    const entities = base44.asServiceRole.entities;
    const staff = await employeeRosterIdentity(base44, user);
    const taskScope = { $or: [{ assigned_email: user.email }, { responsible_emails: user.email }, { assigned_to: staff.full_name }, { responsible: staff.full_name }] };
    if (action === 'list') {
      const options = { sort: '-created_date', limit: 25, cursor };
      if (view === 'feedback') return Response.json(await entities.Feedback.filter({ $or: [{ created_by_id: user.id }, { assigned_email: user.email }] }, options));
      if (view === 'complaints') return Response.json(await entities.Complaint.filter({ $or: [{ created_by_id: user.id }, { complainant_name: staff.full_name, complainant_relationship: 'Staff' }] }, options));
      if (view === 'documents') return Response.json(await entities.EmployeeDocument.filter(employeeDocumentScope(staff, user), options));
      if (view === 'certificates') return Response.json(await entities.Certificate.filter({ $or: [{ staff_id: staff.id }, { staff_id: { $in: [null, ''] }, staff_name: staff.full_name }] }, options));
      if (view === 'training') return Response.json(await entities.TrainingCompletion.filter({ $or: [{ learner_id: user.id }, { employee_id: staff.id }, { employee_id: { $in: [null, ''] }, learner_id: { $in: [null, ''] }, employee_name: staff.full_name }, { created_by_id: user.id }] }, { ...options, sort: '-completed_date', limit: 200 }));
      if (view === 'tasks') {
        if (id != null && (typeof id !== 'string' || !id || id.length > 100)) throw new Error('Invalid task.');
        return Response.json(await entities.TodoTask.filter({ $and: [taskScope, { archived: { $ne: true } }, ...(id ? [{ id }] : [])] }, options));
      }
      throw new Error('Unknown personal-record view.');
    }
    if (action === 'startTask' || action === 'finaliseTask') {
      if (typeof id !== 'string' || id.length > 100) throw new Error('Select a task.');
      const page = await entities.TodoTask.filter({ $and: [{ id }, taskScope] }, { limit: 1 });
      if (!page.items[0]) throw new Error('This task is not assigned to you.');
      if (page.items[0].archived || ['Finalised', 'Completed', 'Cancelled', 'Pending Approval'].includes(page.items[0].status)) throw new Error('This task is closed or already awaiting manager sign-off.');
      if (action === 'startTask') {
        await entities.TodoTask.update(id, { status: 'In Progress' });
        return Response.json({ success: true });
      }
      const minutes = Number(values.minutes);
      if (!Number.isFinite(minutes) || minutes < 0 || minutes > 100000) throw new Error('Enter valid time taken.');
      await entities.TodoTask.update(id, { status: 'Pending Approval', completed_date: new Date().toISOString().slice(0, 10), completed_by: staff.full_name, time_taken_minutes: minutes });
      return Response.json({ success: true });
    }
    if (action === 'document') {
      if (typeof values.title !== 'string' || !values.title.trim() || values.title.length > 200 || !TYPES.includes(values.document_type) || typeof values.file_uri !== 'string' || !values.file_uri || values.file_uri.length > 2000 || (values.notes && (typeof values.notes !== 'string' || values.notes.length > 4000)) || (values.expiry_date && !/^\d{4}-\d{2}-\d{2}$/.test(values.expiry_date))) throw new Error('Check the document details.');
      const record = await entities.EmployeeDocument.create({ title: values.title.trim(), document_type: values.document_type, employee_id: staff.id, employee_name: staff.full_name, file_uri: values.file_uri, expiry_date: values.expiry_date || undefined, notes: values.notes || '', status: 'Current' });
      return Response.json({ record });
    }
    if (action === 'complaint') {
      if (typeof values.subject !== 'string' || !values.subject.trim() || values.subject.length > 200 || typeof values.body !== 'string' || !values.body.trim() || values.body.length > 10000) throw new Error('Enter a title and complaint.');
      const record = await entities.Complaint.create({ title: values.subject.trim(), description: values.body.trim(), complaint_id: `CMP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, complainant_name: staff.full_name, complainant_relationship: 'Staff', date_received: new Date().toISOString().slice(0, 10), status: 'Received', category: 'Other', priority: 'Medium' });
      return Response.json({ record });
    }
    // Learner-controlled results cannot establish competency or issue a certificate.
    if (action === 'trainingCompletion' || action === 'trainingCertificate') {
      throw new Error('Learners may request verification, but cannot self-certify competency.');
    }
    if (action === 'requestTrainingReview') {
      if (!/^LMS-(?:[1-9]|[1-4][0-9]|50)$/.test(values.training_module_id || '') || typeof values.module_title !== 'string' || !values.module_title.trim() || values.module_title.length > 200 || typeof values.practice_score !== 'number' || !Number.isFinite(values.practice_score) || values.practice_score < 0 || values.practice_score > 100) throw new Error('Invalid practice review request.');
      const existing = await entities.Certificate.filter({ staff_id: staff.id, training_module_id: values.training_module_id, status: 'Pending Verification' }, { limit: 2 });
      if (!Array.isArray(existing.items) || existing.items.length > 1 || existing.next_cursor || existing.has_more) throw new Error('Pending review records require reconciliation.');
      const record = existing.items[0] || await entities.Certificate.create({
        staff_id: staff.id, staff_name: staff.full_name, training_module_id: values.training_module_id,
        module_title: values.module_title.trim(), status: 'Pending Verification',
        notes: `Learner requested practical review. Learner-reported practice quiz result: ${values.practice_score}%. Not independently verified. No practical competency or certificate issued.`,
      });
      if (!record?.id || record.status !== 'Pending Verification') throw new Error('Review request not confirmed.');
      return Response.json({ record });
    }
    if (action === 'certificateFile') {
      throw new Error('Certificate evidence requires authorised review.');
    }
    throw new Error('Unsupported personal-record action.');
  } catch (error) { return Response.json({ error: error.message || 'Personal-record access denied.' }, { status: 403 }); }
});
import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

import { HR_ROLES, hasAnyRole } from '../../shared/systemAuth.ts';
import { validateDraft, recordPaperworkEvidence } from '../../shared/hrPaperworkEvidence.ts';
import { readEmployeeFiles } from './readEmployeeFiles.ts';

// Only these fields may be written, per document kind.
const ALLOWED_FIELDS = {
  contract: new Set(['staff_profile_id', 'position_title',
    'employment_type', 'classification', 'industrial_instrument', 'manager_name', 'commencement_date', 'end_date',
    'probation_end_date', 'ordinary_weekly_hours', 'hourly_rate', 'position_duties',
    'notes']),
  position: new Set(['staff_profile_id', 'position_title',
    'reports_to', 'employment_type', 'position_purpose', 'key_responsibilities', 'essential_requirements',
    'qualifications_experience', 'performance_measures', 'notes']),
};

/**
 * Saves HR paperwork records (employment contracts and position descriptions).
 * The underlying entities are service-role-write only, so this narrowly scoped
 * function performs the create/update on behalf of an authorised HR user,
 * with an explicit field allowlist.
 */
export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    if (body.action === 'list') return await readEmployeeFiles(base44, user, body);
    if (user.account_status !== 'Active' || user.access_approved !== true || !hasAnyRole(user, HR_ROLES)) {
      return Response.json({ error: 'HR access required' }, { status: 403 });
    }

    const action = body.action;
    const kind = body.kind;
    const data = body.data || {};
    const id = body.id;

    if (action === 'recordEvidence') {
      if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select the current business' }, { status: 403 });
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      return Response.json({ record: await recordPaperworkEvidence(base44.asServiceRole.entities, user, kind, id, data, today) });
    }
    if (action !== 'create') {
      return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
    if (kind !== 'contract' && kind !== 'position') {
      return Response.json({ error: 'kind must be contract or position' }, { status: 400 });
    }
    const entityName = kind === 'contract' ? 'EmployeeEmploymentContract' : 'EmployeePositionDescription';
    const entity = base44.asServiceRole.entities[entityName];
    const cleanData = Object.fromEntries(
      Object.entries(data).filter(([field]) => ALLOWED_FIELDS[kind].has(field)),
    );

    if (action === 'create') {
      if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select the current business' }, { status: 403 });
      validateDraft(kind, cleanData);
      if (!cleanData.staff_profile_id || !String(cleanData.position_title || '').trim() || (kind === 'contract' && !cleanData.commencement_date)) {
        return Response.json({ error: 'Employee profile, position and contract commencement date are required' }, { status: 400 });
      }
      const staff = await base44.asServiceRole.entities.StaffProfile.get(cleanData.staff_profile_id);
      if (!staff) return Response.json({ error: 'Employee profile not found' }, { status: 404 });
      cleanData.employee_name = staff.full_name;
      cleanData.employee_id = staff.employee_number || staff.id;
      cleanData.employee_user_id = staff.linked_user_id || '';
      if (kind === 'contract') cleanData.contract_status = 'Draft'; else cleanData.status = 'Draft';
      const record = await entity.create(cleanData);
      if (!record?.id || (kind === 'contract' ? record.contract_status !== 'Draft' : record.status !== 'Draft')) throw new Error('Draft save not confirmed.');
      return Response.json({ record });
    }
    return Response.json({ error: 'Unsupported operation' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
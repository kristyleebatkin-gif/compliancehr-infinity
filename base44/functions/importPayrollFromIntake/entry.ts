import { hasApprovedAccess } from '../../shared/appAccess.ts';
import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { PAYROLL_ROLES } from '../../shared/payrollIntegrity.ts';

// Legacy free-text extraction is intentionally replaced by a non-mutating review count.
export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const me = await base44.auth.me().catch(() => null);
    const body = await req.json().catch(() => ({}));
    if (!me || !hasApprovedAccess(me) || !PAYROLL_ROLES.includes(me.role)) return Response.json({ error: 'Payroll role required.' }, { status: 403 });
    if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select a specific business first.' }, { status: 400 });
    const count = await base44.asServiceRole.entities.IntakeCase.count({ intake_type: 'Employee', status: { $in: ['Approved', 'Converted to Profile'] } });
    return Response.json({ ok: true, eligible_cases: count, created: 0, updated: 0, message: 'Review only. Confirm banking, identity and super details from the original authorised documents.' });
  } catch {
    return Response.json({ error: 'Intake review unavailable.' }, { status: 500 });
  }
});

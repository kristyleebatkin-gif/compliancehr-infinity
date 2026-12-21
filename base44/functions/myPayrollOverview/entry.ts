import { hasApprovedAccess } from '../../shared/appAccess.ts';
import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { EMPLOYEE_FIELDS, payrollLogMetadata } from '../../shared/payrollIntegrity.ts';

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const me = await base44.auth.me().catch(() => null);
    const body = await req.json().catch(() => ({}));
    if (!me || !hasApprovedAccess(me)) return Response.json({ error: 'Approved account access required.' }, { status: 403 });
    if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select a specific business first.' }, { status: 400 });
    const service = base44.asServiceRole;
    const detailPage = await service.entities.StaffPayrollDetail.filter({ employee_user_id: me.id }, { limit: 2 });
    if ((detailPage.items || []).length > 1) return Response.json({ error: 'Multiple linked payroll records. Contact payroll administration.' }, { status: 409 });
    const record = detailPage.items?.[0] || null;
    const fields = ['id','employee_id','hourly_rate','pay_cycle','super_rate','tax_declaration','verified',...EMPLOYEE_FIELDS];
    const detail = record ? { ...Object.fromEntries(fields.map(k => [k, record[k]])), tfn_recorded: Boolean(record.tfn_number) } : null;
    const [payslips, logs] = await Promise.all([
      service.entities.Payslip.filter({ employee_user_id: me.id, status: { $in: ['Sent','Paid'] } }, { sort: '-pay_period_end', limit: 52 }),
      record ? service.entities.PayrollChangeLog.filter({ payroll_detail_id: record.id }, { sort: '-changed_at', limit: 50 }) : Promise.resolve({ items: [] }),
    ]);
    return Response.json({ ok: true, payroll_detail: detail, payslips: payslips.items || [], timesheets: [], timesheet_note: 'Legacy roster entries use names rather than unique employee IDs. Timesheets are withheld from this payroll view until identity can be verified.', change_log: (logs.items || []).map(payrollLogMetadata) });
  } catch {
    return Response.json({ error: 'Payroll details could not be loaded.' }, { status: 500 });
  }
});

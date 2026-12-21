import { hasApprovedAccess } from '../../shared/appAccess.ts';
import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { PAYROLL_ROLES, payrollChanges, payrollLogMetadata } from '../../shared/payrollIntegrity.ts';

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const me = await base44.auth.me().catch(() => null);
    if (!me || !hasApprovedAccess(me)) return Response.json({ error: 'Approved account access required.' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select a specific business first.' }, { status: 400 });
    const service = base44.asServiceRole;
    const isManager = PAYROLL_ROLES.includes(me.role);
    if (body.action === 'logs') {
      if (!isManager) return Response.json({ error: 'Payroll role required.' }, { status: 403 });
      const page = await service.entities.PayrollChangeLog.filter({}, { sort: '-changed_at', limit: 30 });
      return Response.json({ ok: true, items: (page.items || []).map(payrollLogMetadata) });
    }
    if (body.action === 'create') {
      if (!isManager) return Response.json({ error: 'Payroll role required.' }, { status: 403 });
      const p = await service.entities.StaffProfile.get(String(body.staff_profile_id || ''));
      if (!p?.email || !p?.full_name) return Response.json({ error: 'A staff profile with a name and email is required.' }, { status: 400 });
      const [existing, accounts] = await Promise.all([
        service.entities.StaffPayrollDetail.filter({ staff_profile_id: p.id }, { limit: 2 }),
        service.entities.User.filter({ email: p.email }, { limit: 2 }),
      ]);
      const users = accounts.items || [];
      if (existing.items?.length) return Response.json({ error: 'This staff profile already has a payroll record.' }, { status: 409 });
      if (users.length !== 1 || !hasApprovedAccess(users[0])) return Response.json({ error: 'A unique approved staff account is required first.' }, { status: 409 });
      const linked = await service.entities.StaffPayrollDetail.filter({ employee_user_id: users[0].id }, { limit: 1 });
      if (linked.items?.length) return Response.json({ error: 'This user already has a payroll record.' }, { status: 409 });
      let validated;
      try { validated = payrollChanges({ hourly_rate: body.hourly_rate, pay_cycle: body.pay_cycle }, true); }
      catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
      const created = await service.entities.StaffPayrollDetail.create({ ...validated, staff_profile_id: p.id, employee_user_id: users[0].id, employee_name: p.full_name, employee_email: p.email, employee_id: p.employee_number || '', verified: false });
      if (!created?.id) return Response.json({ error: 'Creation could not be confirmed. Reload before retrying.' }, { status: 502 });
      return Response.json({ ok: true, id: created.id, message: 'Unverified payroll record created.' });
    }
    const id = String(body.id || '');
    const record = id ? await service.entities.StaffPayrollDetail.get(id) : null;
    if (!record) return Response.json({ error: 'Payroll record not found.' }, { status: 404 });
    if (!isManager && record.employee_user_id !== me.id) return Response.json({ error: 'You can only change your own payroll details.' }, { status: 403 });
    let validated;
    try { validated = payrollChanges(body.changes, isManager); }
    catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
    const applied = Object.fromEntries(Object.entries(validated).filter(([field, value]) => String(value) !== String(record[field] ?? '')));
    const fields = Object.keys(applied);
    if (!fields.length) return Response.json({ ok: true, changed: 0, message: 'No actual changes.' });
    const now = new Date().toISOString();
    const updated = await service.entities.StaffPayrollDetail.update(record.id, { ...applied, verified: false });
    if (!updated?.id) return Response.json({ error: 'Save could not be confirmed. Reload before retrying.' }, { status: 502 });
    const warnings = [];
    try {
      await service.entities.PayrollChangeLog.bulkCreate(fields.map(field => ({
        payroll_detail_id: record.id, employee_name: record.employee_name, field,
        old_value: '[restricted]', new_value: '[restricted]',
        changed_by: me.full_name || 'Payroll user', changed_by_user_id: me.id, changed_by_role: me.role, changed_at: now,
        note: 'Payroll detail changed; independent verification required.',
      })));
    } catch { warnings.push('Audit history could not be saved; notify payroll administration.'); }
    try {
      const page = await service.entities.User.list();
      const users = Array.isArray(page) ? page : page.items || [];
      const admins = users.filter(u => PAYROLL_ROLES.includes(u.role) && u.id !== me.id && hasApprovedAccess(u));
      if (admins.length) await service.entities.Notification.bulkCreate(admins.map(u => ({ recipient_id: u.id, type: 'Payroll change alert', message: 'Payroll details changed. Review the restricted payroll register before payment.', read: false })));
    } catch { warnings.push('Administrator notification could not be confirmed.'); }
    return Response.json({ ok: true, changed: fields.length, warnings, message: 'Saved; independent verification required.' });
  } catch {
    return Response.json({ error: 'Payroll operation could not be confirmed. Reload before retrying.' }, { status: 500 });
  }
});

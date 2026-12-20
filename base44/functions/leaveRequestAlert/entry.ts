import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

// Notifies admin/manager staff whenever a leave request is entered, and
// records the entry in the audit log. Called by the Leave Request Alerts
// workflow (entity trigger on LeaveRequest create).
const ADMIN_ROLES = ['admin', 'Provider Administrator', 'Human Resources Manager'];

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const { leave_id } = await req.json();
    if (!leave_id) return Response.json({ error: 'leave_id is required' }, { status: 400 });

    const leave = await base44.asServiceRole.entities.LeaveRequest.get(leave_id);
    if (!leave) return Response.json({ error: 'Leave request not found' }, { status: 404 });

    const dates = [leave.start_date, leave.end_date].filter(Boolean).join(' to ');
    const variables = {
      staff_name: leave.staff_name || 'A staff member',
      leave_type: 'Leave',
      leave_dates: dates || 'Dates not set',
      reason: 'Review the restricted HR register.',
    };

    // Log the leave entry in the audit log
    await base44.asServiceRole.entities.AuditLog.create({
      action: 'Leave request entered',
      entity_type: 'LeaveRequest',
      record_id: String(leave.id),
      record_title: `${variables.staff_name}: ${variables.leave_type} leave`,
      performed_by: user.full_name || user.email || user.id,
      details: `Leave request logged for ${variables.staff_name} (${variables.leave_dates}).`,
      timestamp: new Date().toISOString(),
    });

    // Notify admin staff
    const page = await base44.asServiceRole.entities.User.filter({ role: { $in: ADMIN_ROLES }, account_status: 'Active', access_approved: true }, { limit: 100 });
    if (!Array.isArray(page.items) || page.has_more || page.next_cursor) throw new Error('HR recipient list not confirmed.');
    const recipients = [...new Set(page.items
      .filter((u) => ADMIN_ROLES.includes(u.role) && u.email)
      .map((u) => u.email))];

    const results = await Promise.allSettled(recipients.map((to) =>
      base44.asServiceRole.integrations.Core.SendEmail({
        to,
        template_name: 'LeaveRequestAlert',
        variables,
      })
    ));

    const notified = results.filter((r) => r.status === 'fulfilled').length;
    return Response.json({ ok: notified === recipients.length, notified, intended: recipients.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
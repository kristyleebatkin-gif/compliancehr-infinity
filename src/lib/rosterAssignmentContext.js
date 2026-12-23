import { base44 } from '@/api/base44Client';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { workforce } from '@/lib/workforceClient';

const adjacent = (value, delta) => {
  const day = new Date(value + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + delta);
  return day.toISOString().slice(0, 10);
};

// Everything needed to decide whether a worker can take a shift. Fails closed when incomplete.
export async function readAssignmentContext(from, to = from) {
  const range = { $gte: adjacent(from, -1), $lte: adjacent(to, 1) };
  const [shiftRows, availabilityRows, leaveRows, deadlineRows, documentRows] = await Promise.all([
    readDashboardCollection((options) => base44.entities.Shift.filter({ date: range }, options)),
    readDashboardCollection((options) => base44.entities.StaffAvailability.filter({ date: range, archived: { $ne: true } }, options)),
    workforce('listLeave'),
    readDashboardCollection((options) => base44.entities.NDISComplianceDeadline.filter({ deadline_type: 'Worker Screening' }, options)),
    readDashboardCollection((options) => base44.entities.EmployeeDocument.filter({ expiry_date: { $ne: null } }, options)),
  ]);
  if (shiftRows.error || availabilityRows.error || deadlineRows.error || documentRows.error || !Array.isArray(leaveRows.items)) {
    throw new Error('Cannot confirm shifts, availability, approved leave and worker screening. Nothing was changed.');
  }
  const screening = [
    ...deadlineRows.items.map((r) => ({ owner: r.owner, due_date: r.due_date })),
    ...documentRows.items.filter((d) => !['Expired', 'Revoked', 'Archived'].includes(d.status) && /worker screening/i.test(`${d.document_type || ''} ${d.title || ''} ${d.category || ''}`))
      .map((d) => ({ owner: d.employee_name, due_date: d.expiry_date })),
  ];
  return { shifts: shiftRows.items, availability: availabilityRows.items, leaves: leaveRows.items, screening };
}

import { base44, getClientTenantContext } from '@/api/base44Client';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { workforce } from '@/lib/workforceClient';
import { hasApprovedAccess } from '@/lib/roles';

const adjacent = (value, delta) => {
  const day = new Date(value + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + delta);
  return day.toISOString().slice(0, 10);
};
const scope = user => {
  const tenantId=user?.tenant_id || user?.data?.tenant_id;
  if (!user?.id || !tenantId || !hasApprovedAccess(user) ||
      (user.tenant_id && user.data?.tenant_id && user.tenant_id !== user.data.tenant_id) ||
      user.platform_access_scope === 'metadata_owner' || user.data?.platform_access_scope === 'metadata_owner')
    throw new Error('Approved business access is required before assigning a shift.');
  return { tenantId, actorId:user.id, role:user.role };
};
const sameScope = (a,b) => a.tenantId === b.tenantId && a.actorId === b.actorId && a.role === b.role;

// Complete scoped reads; failure never implies a verified clearance.
export async function readAssignmentContext(from, to = from) {
  const actor = scope(await base44.auth.me());
  const { tenantId } = actor;
  const range = { $gte: adjacent(from, -1), $lte: adjacent(to, 1) };
  const [shiftRows, availabilityRows, leaveRows, staffRows, screeningRows] = await Promise.all([
    readDashboardCollection(options => base44.entities.Shift.filter({ tenant_id:tenantId,date:range }, options)),
    readDashboardCollection(options => base44.entities.StaffAvailability.filter({ tenant_id:tenantId,date:range,archived:{ $ne:true } }, options)),
    workforce('listLeave'),
    readDashboardCollection(options => base44.entities.StaffProfile.filter({ tenant_id:tenantId }, {
      ...options, fields:['id','tenant_id','full_name','status'],
    })),
    readDashboardCollection(options => base44.entities.WorkforceAssuranceRecord.filter({
      tenant_id:tenantId,record_type:'Screening Verification',screening_type:'NDIS Worker Screening',
    }, { ...options, fields:['id','tenant_id','staff_id','staff_name','record_type','screening_type','record_date','verification_date','verification_source','verification_reference','reviewer','expiry_date','status'] })),
  ]);
  const collections=[shiftRows,availabilityRows,staffRows,screeningRows];
  if (collections.some(result => result.error || result.items.some(row => row.tenant_id !== tenantId ||
      (row.data?.tenant_id && row.data.tenant_id !== tenantId))) || !Array.isArray(leaveRows.items) || leaveRows.staff !== null ||
      leaveRows.items.some(row => row?.tenant_id !== tenantId || (row.data?.tenant_id && row.data.tenant_id !== tenantId)) ||
      !sameScope(actor,scope(await base44.auth.me())) || getClientTenantContext().tenantId !== tenantId)
    throw new Error('Cannot confirm business-scoped shifts, leave, availability and verified worker screening. Nothing was changed.');
  const dateParts = new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const today = ['year','month','day'].map(type => dateParts.find(part => part.type === type)?.value).join('-');
  return { ...actor,today,shifts:shiftRows.items,availability:availabilityRows.items,leaves:leaveRows.items,
    staffProfiles:staffRows.items,screening:screeningRows.items };
}

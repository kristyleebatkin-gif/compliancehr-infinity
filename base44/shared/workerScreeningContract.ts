type ScopedRecord = { tenant_id?: string; data?: { tenant_id?: string } };
type ScreeningShift = ScopedRecord & { date?: string; start_time?: string; end_time?: string; staff_profile_id?: string; employee_name?: string };
type ScreeningStaff = ScopedRecord & { id?: string; full_name?: string; status?: string };
type ScreeningRecord = ScopedRecord & { staff_id?: string; staff_name?: string; record_type?: string; screening_type?: string; record_date?: string; verification_date?: string; expiry_date?: string; status?: string; reviewer?: string; verification_source?: string; verification_reference?: string };
type ScreeningContext = { tenantId?: string; today?: string; staffProfiles?: ScreeningStaff[]; screening?: ScreeningRecord[] };

// Owner decision: no roster override for absent, expired or unverified screening.
// A deadline, uploaded document or name match is not a verified clearance.
const validDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
const nonempty = (value: unknown): value is string => typeof value === 'string' && Boolean(value.trim());
const exactTenant = (record: ScopedRecord | undefined, tenantId?: string) => Boolean(tenantId && record?.tenant_id === tenantId &&
  (!record.data?.tenant_id || record.data.tenant_id === tenantId));
const validTime = (value: unknown): value is string => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const nextDay = (date: string) => new Date(Date.parse(date) + 86400000).toISOString().slice(0,10);

export function screeningProblem(shift: ScreeningShift, { tenantId, today, staffProfiles, screening }: ScreeningContext = {}): string | null {
  if (!validDay(today) || !validDay(shift?.date) || !validTime(shift.start_time) ||
      !validTime(shift.end_time) || shift.start_time === shift.end_time)
    return 'Shift date or time could not be verified for worker screening';
  if (!nonempty(shift.staff_profile_id) || !Array.isArray(staffProfiles) || !Array.isArray(screening))
    return 'No linked worker screening evidence could be verified';
  const matches = staffProfiles.filter(person => person.id === shift.staff_profile_id);
  if (matches.length !== 1 || !exactTenant(matches[0], tenantId) ||
      matches[0].full_name !== shift.employee_name || matches[0].status !== 'Active')
    return 'The selected active worker profile could not be verified';
  if (shift.tenant_id && shift.tenant_id !== tenantId) return 'Shift business scope could not be verified';
  const records = screening.filter(row => row.staff_id === shift.staff_profile_id &&
    row.record_type === 'Screening Verification' && row.screening_type === 'NDIS Worker Screening');
  if (!records.length) return 'No worker screening verification is recorded for the linked worker';
  // A newer draft/adverse record or conflicting same-day decision needs reconciliation.
  if (records.some(row => !exactTenant(row,tenantId) || !validDay(row.record_date) || row.record_date > today))
    return 'Worker screening evidence scope or date could not be verified';
  const last = records.map(row => row.record_date).sort().pop();
  const latest = records.filter(row => row.record_date === last);
  if (latest.length !== 1) return 'Conflicting worker screening records need review';
  const record = latest[0];
  if (!validDay(record.record_date) || record.staff_name !== shift.employee_name || !['Verified','Current'].includes(record.status || '') || !nonempty(record.reviewer) ||
      !nonempty(record.verification_source) || !nonempty(record.verification_reference) ||
      !validDay(record.verification_date) || record.verification_date > today ||
      record.verification_date > shift.date || record.verification_date > record.record_date ||
      !validDay(record.expiry_date) || record.expiry_date < record.verification_date)
    return 'Worker screening is not verified; review the assurance register';
  const endDay = shift.end_time < shift.start_time ? nextDay(shift.date) : shift.date;
  if (record.expiry_date < today || record.expiry_date < endDay)
    return 'Worker screening expires before the shift is complete';
  return null;
}


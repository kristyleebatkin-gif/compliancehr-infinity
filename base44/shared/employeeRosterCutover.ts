// Pure, read-only reconciliation candidate for the existing canonical roster.
// Only a trusted administrator adapter may supply a complete isolated tenant
// snapshot; this module neither queries live data nor infers a link from a name.
import { calendarDate } from './reviewCycleSafety.ts';
type Row = { id: string; tenant_id?: string; data?: Record<string, unknown>; [key: string]: unknown };
type TableName = 'accounts' | 'memberships' | 'staff' | 'participants' | 'shifts';
type Table = { complete: boolean; rows: Row[] };
type Finding = { table: TableName; recordId: string; reason: string };
const KEYS: TableName[] = ['accounts','memberships','staff','participants','shifts'];
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v) && v !== '__unlinked__';
const absent = (v: unknown) => v === undefined || v === null || v === '';
function value(row: Row, key: string) {
  const top = row[key], nested = row.data?.[key];
  if (!absent(top) && !absent(nested) && top !== nested) return undefined;
  return absent(top) ? nested : top;
}
const email = (v: unknown): string => typeof v === 'string' ? v.trim().toLowerCase() : '';
const unique = (rows: Row[], predicate: (row: Row) => boolean) => {
  const matched = rows.filter(predicate);
  return matched.length === 1 ? matched[0] : undefined;
};
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validName = (value: unknown) => typeof value === 'string' && !!value.trim();

/** Inspect the accepted scope only; do not pass records to an unapproved caller.
 * Findings contain stable internal IDs and reason codes, never names or content.
 * Even a clean synthetic snapshot is not hosted permission or release evidence.
 */
export function inspectRosterCutover(input: { tenant: string; today: string; tables: Record<TableName, Table> }) {
  const { tenant, tables } = input;
  const today = calendarDate(input.today);
  if (!id(tenant) || !today || !tables) return { state:'unavailable' as const, reason:'invalid_scope' };
  for (const key of KEYS) {
    const table = tables[key];
    if (table?.complete !== true || !Array.isArray(table.rows)) return { state:'unavailable' as const, reason:'incomplete_snapshot', table:key };
    const known = new Set<string>();
    for (const row of table.rows) {
      if (!row || !id(row.id) || value(row,'tenant_id') !== tenant || known.has(row.id)) return { state:'unavailable' as const, reason:'malformed_or_foreign_record', table:key };
      known.add(row.id);
    }
  }
  const { accounts, memberships, staff, participants, shifts } = Object.fromEntries(KEYS.map(key => [key,tables[key].rows])) as Record<TableName, Row[]>;
  const findings: Finding[] = [];
  const issue = (table: TableName, row: Row, reason: string) => findings.push({table,recordId:row.id,reason});
  const readyStaff = new Set<string>();
  const employees = accounts.filter(a => a.role === 'Employee' && a.account_status === 'Active' && a.access_approved === true);
  for (const account of employees) {
    const linked = value(account,'personal_staff_profile_id'), mail = email(account.email);
    if (!id(linked) || !validEmail(mail)) { issue('accounts',account,'employee_identity_unlinked'); continue; }
    const profile = unique(staff,s => s.id === linked);
    if (!profile || profile.email !== account.email || !validName(profile.full_name) || !['Active','On Leave','Inactive'].includes(String(profile.status)) ||
        staff.filter(s => email(s.email) === mail).length !== 1 || accounts.filter(a => email(a.email) === mail).length !== 1 ||
        employees.filter(a => value(a,'personal_staff_profile_id') === linked).length !== 1) {
      issue('accounts',account,'profile_identity_conflict'); continue;
    }
    const candidates = memberships.filter(m => m.user_id === account.id && m.status === 'Active');
    const member = candidates.length === 1 ? candidates[0] : undefined;
    if (!member || member.membership_role !== 'Employee' || (!absent(member.user_email) && member.user_email !== account.email) ||
        (!absent(member.starts_on) && (!calendarDate(member.starts_on) || String(member.starts_on) > today)) ||
        (!absent(member.ends_on) && (!calendarDate(member.ends_on) || String(member.ends_on) < today))) {
      issue('accounts',account,'membership_unverified'); continue;
    }
    readyStaff.add(linked);
  }
  let linkedShifts = 0;
  for (const shift of shifts) {
    if (!id(shift.staff_profile_id) || !id(shift.participant_id)) { issue('shifts',shift,'stable_assignment_missing'); continue; }
    const worker = unique(staff,s => s.id === shift.staff_profile_id);
    const person = unique(participants,p => p.id === shift.participant_id);
    if (!worker || !person) { issue('shifts',shift,'linked_record_missing'); continue; }
    if (!validName(worker.full_name) || !validName(person.full_name) || shift.employee_name !== worker.full_name || shift.participant_name !== person.full_name) {
      issue('shifts',shift,'display_label_conflict'); continue;
    }
    if (!calendarDate(shift.date) || !['Scheduled','In Progress','Completed','Missed','Cancelled'].includes(String(shift.status))) {
      issue('shifts',shift,'shift_date_or_state_invalid'); continue;
    }
    linkedShifts++;
    // Historical rows remain preserved even when employees are no longer active.
    if (['Scheduled','In Progress'].includes(String(shift.status)) && !readyStaff.has(worker.id)) issue('shifts',shift,'current_worker_access_unverified');
    if (shift.status === 'Scheduled' && (worker.status !== 'Active' || person.status !== 'Active' || person.admin_approved !== true)) issue('shifts',shift,'current_assignment_eligibility_unverified');
  }
  const counts = Object.fromEntries([...new Set(findings.map(f => f.reason))].sort().map(reason => [reason,findings.filter(f => f.reason===reason).length]));
  return {state:findings.length ? 'review_required' as const : 'snapshot_links_checked' as const,
    scanned:{accounts:accounts.length,eligibleEmployeeAccounts:employees.length,verifiedEmployeeLinks:readyStaff.size,shifts:shifts.length,linkedShifts},
    counts,findings,writesPerformed:0};
}

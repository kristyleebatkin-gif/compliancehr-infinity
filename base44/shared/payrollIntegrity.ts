export const PAYROLL_ROLES = ['admin', 'Provider Administrator', 'Finance & Accounts Officer', 'Human Resources Manager'];
export const EMPLOYEE_FIELDS = ['bsb', 'account_number', 'account_name', 'super_fund_name', 'super_member_number'];
const NUMERIC = ['hourly_rate', 'super_rate', 'salary_sacrifice', 'allowances_per_pay'];
const MANAGER_FIELDS = [...EMPLOYEE_FIELDS, ...NUMERIC, 'tfn_number', 'pay_cycle', 'tax_declaration', 'notes'];
export function payrollChanges(input: unknown, manager: boolean): Record<string, string | number | boolean> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid payroll changes.');
  const result: Record<string, string | number | boolean> = {};
  for (const [key, raw] of Object.entries(input)) {
    if (!(manager ? MANAGER_FIELDS : EMPLOYEE_FIELDS).includes(key)) throw new Error('Field is not editable: ' + key);
    if (NUMERIC.includes(key)) {
      if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) throw new Error('Enter a valid ' + key);
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || (key === 'super_rate' && n > 100)) throw new Error('Enter a valid ' + key);
      result[key] = n;
    } else {
      if (typeof raw !== 'string') throw new Error('Enter text for ' + key);
      const v = raw.trim();
      if (v.length > (key === 'notes' ? 1000 : 150)) throw new Error('Value too long: ' + key);
      if (key === 'bsb' && v && !/^\d{3}-?\d{3}$/.test(v)) throw new Error('Enter a six-digit BSB.');
      if (key === 'account_number' && v && !/^\d{5,10}$/.test(v)) throw new Error('Enter a valid bank account number.');
      if (key === 'tfn_number' && v && !/^\d{8,9}$/.test(v.replaceAll(' ', ''))) throw new Error('Enter a valid TFN format.');
      if (key === 'pay_cycle' && !['Weekly', 'Fortnightly', 'Monthly'].includes(v)) throw new Error('Select a valid pay cycle.');
      result[key] = v;
    }
  }
  return result;
}
export function payrollLogMetadata(log: any) {
  return { id: log.id, payroll_detail_id: log.payroll_detail_id, employee_name: log.employee_name, field: log.field, changed_at: log.changed_at, changed_by: log.changed_by };
}

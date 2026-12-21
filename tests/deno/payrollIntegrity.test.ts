import { assertEquals, assertThrows } from 'jsr:@std/assert';
import { payrollChanges, payrollLogMetadata } from '../../base44/shared/payrollIntegrity.ts';
Deno.test('payroll writes allow only validated editable fields and preserve number types', () => {
  assertEquals(payrollChanges({hourly_rate: '42.50', super_rate: 12}, true), {hourly_rate: 42.5, super_rate: 12});
  assertThrows(() => payrollChanges({employee_user_id: 'another'}, true));
  assertThrows(() => payrollChanges({tenant_id: 'another'}, true));
  assertThrows(() => payrollChanges({verified: true}, true));
  assertThrows(() => payrollChanges({hourly_rate: 80}, false));
  assertThrows(() => payrollChanges({super_rate: 101}, true));
  assertThrows(() => payrollChanges({hourly_rate: -1}, true));
  assertThrows(() => payrollChanges({bsb: '123'}, false));
  assertEquals(payrollChanges({bsb:'123-456', account_number:'00123456'}, false), {bsb:'123-456', account_number:'00123456'});
});
Deno.test('private audit values are never exposed by metadata projection', () => {
  const meta = payrollLogMetadata({id: 'log', field: 'tfn_number', old_value: '111111111', new_value: '222222222', note: 'private'});
  assertEquals('old_value' in meta, false);
  assertEquals('new_value' in meta, false);
  assertEquals('note' in meta, false);
});

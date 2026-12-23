import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveredHours, invoicedShiftIds, linesFromShifts } from '../src/lib/invoiceFromShifts.js';
import { validateInvoiceLines } from '../src/lib/financeIntegrity.js';

const shift = (over = {}) => ({
  id: 's1', participant_id: 'p1', employee_name: 'Worker One', date: '2026-12-01', start_time: '09:00', end_time: '12:00', break_minutes: 0,
  clock_in: '2026-11-30T23:00:00.000Z', clock_out: '2026-12-01T02:00:00.000Z', status: 'Completed', approval_status: 'Approved',
  service_type: 'Community Access', support_item_number: '04_104_0125_6_1', billable_rate: 70, ...over,
});
const clear = (id = 's1') => [{ shift_id: id, state: 'incomplete', blockers: [] }];
const build = (shifts, rows = clear(), existing = new Set()) => linesFromShifts({ shifts, rows, participantId: 'p1', existing });

test('a delivered, approved, evidenced shift becomes a line that passes invoice checks', () => {
  const { lines, skipped } = build([shift()]);
  assert.equal(skipped.length, 0);
  assert.equal(lines[0].qty, 3);
  assert.equal(lines[0].unit_price, 70);
  assert.equal(lines[0].shift_id, 's1');
  assert.deepEqual(validateInvoiceLines(lines), []);
});
test('never bills more than was booked or more than was worked', () => {
  assert.equal(deliveredHours(shift({ clock_out: '2026-12-01T03:00:00.000Z' })), 3);
  assert.equal(deliveredHours(shift({ clock_out: '2026-12-01T01:30:00.000Z' })), 2.5);
  assert.equal(deliveredHours(shift({ break_minutes: 30 })), 2.5);
  assert.equal(deliveredHours(shift({ start_time: '22:00', end_time: '01:00' })), 3);
});
test('server blockers, missing attendance, other participants and earlier invoices are left out with a reason', () => {
  assert.match(build([shift()], [{ shift_id: 's1', state: 'blocked', blockers: [{ label: 'No service note' }] }]).skipped[0].reason, /No service note/);
  assert.match(build([shift()], []).skipped[0].reason, /not been checked/);
  assert.match(build([shift({ clock_out: '' })]).skipped[0].reason, /start and finish/);
  assert.equal(build([shift({ participant_id: 'p2' })]).lines.length, 0);
  assert.match(build([shift()], clear(), new Set(['s1'])).skipped[0].reason, /already on an invoice/i);
  assert.match(build([shift({ invoiced: true })]).skipped[0].reason, /already on an invoice/i);
});
test('a missing price stays at zero so the invoice cannot be saved until a person sets it', () => {
  const { lines } = build([shift({ billable_rate: undefined })]);
  assert.equal(lines[0].unit_price, 0);
  assert.ok(validateInvoiceLines(lines).length > 0);
});
test('shifts already on saved invoices are found, and unreadable lines stop the check', () => {
  assert.deepEqual([...invoicedShiftIds([{ line_items: '[{"shift_id":"s1"},{"code":"x"}]' }])], ['s1']);
  assert.throws(() => invoicedShiftIds([{ invoice_number: 'INV-9', line_items: '{bad' }]), /INV-9/);
});

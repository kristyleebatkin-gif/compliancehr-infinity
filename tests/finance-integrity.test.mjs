import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, isCalendarDate, validateInvoiceLines, exactPaymentMatch, sumLineCents } from '../src/lib/financeIntegrity.js';
test('invoice quantity and price, identity reference and date validation', () => {
  const valid = { code: 'TEST', description: 'Test service', unit: 'hour', qty: '1.5', unit_price: '40.20', service_date: '2026-12-02', evidence_reference: 'test only', shift_id: 'test-shift' };
  assert.deepEqual(validateInvoiceLines([valid]), []);
  assert.equal(sumLineCents([valid]), 6030);
  assert.ok(validateInvoiceLines([{...valid, qty: -1}]).length);
  assert.ok(validateInvoiceLines([{...valid, unit_price: 'Infinity'}]).length);
  assert.ok(validateInvoiceLines([valid, valid]).some(x => x.includes('Duplicate')));
  assert.ok(validateInvoiceLines([{...valid, service_date: '2026-02-30'}]).length);
  assert.equal(isCalendarDate('2026-02-30'), false);
  assert.equal(cents(''), null);
});
test('only an exact new received payment for an issued invoice can be matched', () => {
  const line = {statement_date: '2026-12-02', amount: 50.01};
  const invoice = {status: 'Sent', amount: 50.01};
  assert.equal(exactPaymentMatch(line, invoice), true);
  for (const bad of [{...line, amount: 50}, {...line, reconciled: true}, {...line, matched_invoice_id: 'existing'}, {...line, amount: -50.01}]) assert.equal(exactPaymentMatch(bad, invoice), false);
  assert.equal(exactPaymentMatch(line, {...invoice, status: 'Draft'}), false);
  assert.equal(exactPaymentMatch(line, {...invoice, status: 'Paid'}), false);
});

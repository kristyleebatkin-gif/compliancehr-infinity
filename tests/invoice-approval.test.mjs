import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INVOICE_STATUSES, MANUAL_INVOICE_STATUSES, isUnsentInvoice, invoiceApprovalProblems,
  approvalPatch, sumInvoices, sendApprovedInvoices,
} from '../src/lib/invoiceApproval.js';

const good = { id: '1', invoice_number: 'INV-1', status: 'Draft', client_email: 'pm@example.com', amount: 120.5, participant_id: 'p1', client_name: 'Biller', issue_date: '2026-11-17', due_date: '2026-12-01', line_items: JSON.stringify([{ code: '01_011_0107_1_1', description: 'Support', unit: 'hour', qty: 2, unit_price: 60.25, service_date: '2026-11-16', evidence_reference: 'reviewed record 1' }]) };

test('status flow includes Approved between Draft and Sent', () => {
  assert.deepEqual(INVOICE_STATUSES, ['Draft', 'Approved', 'Sent', 'Paid', 'Overdue']);
});

test('Approved and Sent cannot be picked by hand', () => {
  assert.ok(!MANUAL_INVOICE_STATUSES.includes('Sent'));
  assert.ok(!MANUAL_INVOICE_STATUSES.includes('Approved'));
});

test('drafts and approved invoices count as unsent', () => {
  assert.equal(isUnsentInvoice({ status: 'Draft' }), true);
  assert.equal(isUnsentInvoice({ status: 'Approved' }), true);
  assert.equal(isUnsentInvoice({ status: 'Sent' }), false);
  assert.equal(isUnsentInvoice({ status: 'Overdue' }), false);
});

test('a complete draft has no approval problems', () => {
  assert.deepEqual(invoiceApprovalProblems(good), []);
});

test('missing email, zero total and no lines block approval', () => {
  assert.ok(invoiceApprovalProblems({ ...good, client_email: '' }).includes('No billing email'));
  assert.ok(invoiceApprovalProblems({ ...good, client_email: 'not-an-email' }).includes('Billing email looks wrong'));
  assert.ok(invoiceApprovalProblems({ ...good, amount: 0 }).includes('Total is $0 or missing'));
  assert.ok(invoiceApprovalProblems({ ...good, amount: undefined }).includes('Total is $0 or missing'));
  assert.ok(invoiceApprovalProblems({ ...good, line_items: '[]' }).includes('No line items'));
  assert.ok(invoiceApprovalProblems({ ...good, line_items: 'not json' }).includes('No line items'));
});

test('only drafts can be approved', () => {
  assert.ok(invoiceApprovalProblems({ ...good, status: 'Sent' }).length > 0);
  assert.ok(invoiceApprovalProblems(null).length > 0);
});

test('approval records who and when, and does not mark sent', () => {
  const patch = approvalPatch('Sherelle Dalton', new Date('2026-11-17T10:00:00Z'));
  assert.deepEqual(patch, { status: 'Approved', approved_by: 'Sherelle Dalton', approved_at: '2026-11-17T10:00:00.000Z' });
  assert.equal(patch.sent_at, undefined);
});

test('totals add up to the cent', () => {
  assert.equal(sumInvoices([{ amount: 0.1 }, { amount: 0.2 }, { amount: '10' }]), 10.3);
});

test('legacy returned email or uncertain outcome never issues an invoice', async () => {
  const approved = [
    { ...good, id: 'a', invoice_number: 'A', status: 'Approved' },
    { ...good, id: 'b', invoice_number: 'B', status: 'Approved', client_email: 'fail@example.com' },
    { ...good, id: 'c', invoice_number: 'C', status: 'Approved', client_email: '' },
    { ...good, id: 'd', invoice_number: 'D', status: 'Draft' },
  ];
  const attempted = [];
  const emailed = [];
  const result = await sendApprovedInvoices(approved, {
    prepare: async invoice => attempted.push(invoice.id),
    sendEmail: async (payload) => {
      emailed.push(payload.to);
      if (payload.to === 'fail@example.com') return { data: { error: 'Mailbox unavailable' } };
      return { data: { ok: true } };
    },
    markSent: async () => assert.fail('no verified delivery'),
  });
  assert.deepEqual(result.sent, []);
  assert.deepEqual(attempted, ['a', 'b']);
  assert.deepEqual(emailed, ['pm@example.com', 'fail@example.com']);
  assert.deepEqual(result.unconfirmed.map(({invoice,kind}) => [invoice.id,kind]), [['a','request-returned-unverified'],['b','outcome-unknown']]);
  const reasons = Object.fromEntries(result.failed.map((f) => [f.invoice.id, f.reason]));
  assert.equal(reasons.c, 'No valid billing email');
  assert.match(reasons.d, /Not approved/);
});

test('post-attempt timeout holds invoice and does not retry', async () => {
  let attempts = 0, calls = 0;
  const result = await sendApprovedInvoices([{ ...good, status: 'Approved' }], {
    prepare: async () => { attempts++; },
    sendEmail: async () => { calls++; throw new Error('timeout'); },
    markSent: async () => assert.fail('must not mark Sent'),
  });
  assert.equal(attempts, 1);
  assert.equal(calls, 1);
  assert.equal(result.sent.length, 0);
  assert.equal(result.unconfirmed[0].kind, 'outcome-unknown');
  assert.match(result.unconfirmed[0].reason, /Reconcile before sending again/);
});

test('missing email delivery receipt never marks sent', async () => {
  const outcome = await sendApprovedInvoices([{...good, status: 'Approved'}], { prepare: async () => {}, sendEmail: async () => ({ data: {} }), markSent: async () => assert.fail('must not mark Sent') });
  assert.equal(outcome.sent.length, 0);
  assert.equal(outcome.unconfirmed[0].kind, 'outcome-unknown');
});

test('prior attempt and failed preparation never invoke email', async () => {
  const outcome = await sendApprovedInvoices([
    {...good, id: 'a', status: 'Approved', send_attempt_at: '2026-11-20'},
    {...good, id: 'b', status: 'Approved'},
  ], { prepare: async () => { throw new Error('attempt not recorded'); }, sendEmail: async () => assert.fail('must not invoke') });
  assert.equal(outcome.failed.length, 2);
  assert.equal(outcome.unconfirmed.length, 0);
});

test('missing prepare fails closed before email request', async () => {
  const outcome = await sendApprovedInvoices([{...good, status: 'Approved'}], { sendEmail: async () => assert.fail('must not invoke') });
  assert.match(outcome.failed[0].reason, /attempt recording is required/);
});

test('draft checks totals and actual evidence', () => {
  assert.ok(invoiceApprovalProblems({...good, amount: 5}).includes('Line total does not match invoice total'));
  const lines = JSON.parse(good.line_items); delete lines[0].service_date; delete lines[0].evidence_reference;
  assert.equal(invoiceApprovalProblems({...good, line_items: JSON.stringify(lines)}).length, 2);
  assert.ok(!MANUAL_INVOICE_STATUSES.includes('Paid'));
});

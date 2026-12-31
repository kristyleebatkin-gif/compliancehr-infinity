import { validateInvoiceLines, sumLineCents, cents, isCalendarDate } from './financeIntegrity.js';
import { observeAppEmailRequest, appEmailWarning } from './appEmailReceipt.js';
// Invoice approval rules: Draft -> Approved -> Sent -> Paid (Overdue once a sent invoice passes its due date).
// "Approved" means checked and ready to go out. Email requests without verified receipt cannot mark it "Sent".
// Pure helpers (no SDK imports) so they can be unit tested.

export const INVOICE_STATUSES = ['Draft', 'Approved', 'Sent', 'Paid', 'Overdue'];

// Statuses a person can pick by hand from the status menu. "Approved" comes only from the
// review-and-approve screen and "Sent" requires separately verified issuance.
export const MANUAL_INVOICE_STATUSES = [];

// No verified issuance recorded: these must not be chased for payment or matched to bank lines.
export function isUnsentInvoice(invoice) {
  return invoice?.status === 'Draft' || invoice?.status === 'Approved';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function invoiceLineCount(invoice) {
  try {
    const lines = JSON.parse(invoice?.line_items || '[]');
    return Array.isArray(lines) ? lines.length : 0;
  } catch {
    return 0;
  }
}

// Reasons an invoice cannot be approved yet. An empty list means it can be approved.
export function invoiceApprovalProblems(invoice) {
  const problems = [];
  if (!invoice) return ['Invoice record is missing'];
  if (invoice.status !== 'Draft') problems.push(`Already ${String(invoice.status || 'processed').toLowerCase()}`);
  if (!String(invoice.invoice_number || '').trim()) problems.push('No invoice number');
  const email = String(invoice.client_email || '').trim();
  if (!email) problems.push('No billing email');
  else if (!EMAIL_PATTERN.test(email)) problems.push('Billing email looks wrong');
  const amount = Number(invoice.amount);
  if (!Number.isFinite(amount) || amount <= 0) problems.push('Total is $0 or missing');
  let lines = [];
  try { lines = JSON.parse(invoice.line_items || '[]'); } catch { /* invalid */ }
  problems.push(...validateInvoiceLines(lines));
  if (!invoice.participant_id || !String(invoice.client_name || '').trim()) problems.push('Participant and billing identity required');
  if (!isCalendarDate(invoice.issue_date) || !isCalendarDate(invoice.due_date) || invoice.due_date < invoice.issue_date) problems.push('Valid issue and due dates required');
  if (sumLineCents(lines) !== cents(invoice.amount)) problems.push('Line total does not match invoice total');
  return problems;
}

export function approvalPatch(approvedBy, now = new Date()) {
  return { status: 'Approved', approved_by: approvedBy || 'Unknown user', approved_at: now.toISOString() };
}

export function sumInvoices(invoices) {
  return Math.round((invoices || []).reduce((sum, inv) => sum + Number(inv.amount || 0), 0) * 100) / 100;
}

export function formatAud(value) {
  return Number(value || 0).toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
}

export function defaultInvoiceEmail(invoice, businessName) {
  const name = businessName || 'our business';
  return {
    to: String(invoice.client_email || '').trim(),
    subject: `Invoice ${invoice.invoice_number} from ${name}`,
    body: `Hi,\n\nPlease find attached invoice ${invoice.invoice_number} for NDIS supports delivered to ${invoice.participant_name || invoice.client_name || 'the participant'}.\n\nTotal due: $${Number(invoice.amount || 0).toFixed(2)}\nDue: ${invoice.due_date || ''}\n\nPayment details are included on the invoice.\n\nKind regards,\n${businessName || ''}`,
  };
}

// Requests email for approved invoices one at a time. The legacy email endpoint has no verified
// receipt; retain Approved and the persisted attempt. Do not issue another request for an attempted invoice.
// deps: { sendEmail(payload) -> Promise, prepare(invoice) -> Promise, buildAttachment(invoice) -> string|undefined, businessName }
export async function sendApprovedInvoices(invoices, deps) {
  const sent = []; // Current provider never establishes a verified issuance receipt.
  const failed = [];
  const unconfirmed = [];
  for (const invoice of invoices || []) {
    if (invoice.status !== 'Approved') {
      failed.push({ invoice, reason: `Not approved (status ${invoice.status || 'unknown'})` });
      continue;
    }
    if (invoice.send_attempt_at) {
      failed.push({ invoice, reason: 'Existing send attempt requires reconciliation.' });
      continue;
    }
    const email = defaultInvoiceEmail(invoice, deps.businessName);
    if (!email.to || !EMAIL_PATTERN.test(email.to)) {
      failed.push({ invoice, reason: 'No valid billing email' });
      continue;
    }
    try {
      const payload = { to: email.to, subject: email.subject, body: email.body };
      const content = deps.buildAttachment ? deps.buildAttachment(invoice) : undefined;
      if (content) payload.attachments = [{ filename: `Invoice-${invoice.invoice_number}.pdf`, content }];
      if (deps.buildAttachment && !content) throw new Error("Invoice PDF could not be generated.");
      if (typeof deps.prepare !== 'function') throw new Error('Send attempt recording is required. No email requested.');
      await deps.prepare(invoice);
      const receipt = await observeAppEmailRequest(() => deps.sendEmail(payload));
      unconfirmed.push({ invoice, kind: receipt.kind, reason: appEmailWarning(receipt, 'Invoice remains Approved.').description });
    } catch (error) {
      failed.push({ invoice, reason: error?.message || 'Email request preparation incomplete; review before retrying' });
    }
  }
  return { sent, failed, unconfirmed };
}

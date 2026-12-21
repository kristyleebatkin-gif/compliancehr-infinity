export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function cents(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '' || !Number.isFinite(Number(value))) return null;
  return Math.round(Number(value) * 100);
}
export function validateInvoiceLines(lines) {
  if (!Array.isArray(lines) || !lines.length) return ['No line items'];
  const problems = [];
  const ids = new Set();
  lines.forEach((line, i) => {
    const n = i + 1;
    if (!line || typeof line !== 'object') { problems.push('Invalid line ' + n); return; }
    if (!String(line.code || '').trim() || !String(line.description || '').trim() || !String(line.unit || '').trim()) problems.push('Line ' + n + ': item code, description and unit required');
    if (!isCalendarDate(line.service_date)) problems.push('Line ' + n + ': actual service date required');
    if (!Number.isFinite(Number(line.qty)) || Number(line.qty) <= 0 || cents(line.unit_price) === null || cents(line.unit_price) <= 0) problems.push('Line ' + n + ': positive quantity and reviewed unit price required');
    if (!String(line.evidence_reference || '').trim()) problems.push('Line ' + n + ': service and rate evidence reference required');
    if (line.shift_id) {
      if (ids.has(line.shift_id)) problems.push('Duplicate shift reference on line ' + n);
      ids.add(line.shift_id);
    }
  });
  return problems;
}
export function sumLineCents(lines) {
  if (!Array.isArray(lines)) return 0;
  return lines.reduce((total, l) => total + (cents(Number(l?.qty) * Number(l?.unit_price)) ?? 0), 0);
}
export function exactPaymentMatch(line, invoice) {
  return Boolean(line && invoice && !line.reconciled && !line.matched_invoice_id && ['Sent', 'Overdue'].includes(invoice.status)
    && isCalendarDate(line.statement_date) && cents(line.amount) > 0 && cents(line.amount) === cents(invoice.amount));
}
export function invoiceNumber(prefix = 'INV') {
  return prefix + '-' + new Date().toISOString().slice(0,10).replaceAll('-', '') + '-' + globalThis.crypto.randomUUID().slice(0, 12).toUpperCase();
}

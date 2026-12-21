import { downloadCsv, fetchAllRecords } from '@/lib/csvExport';
import { parseLineItems, lineAmount } from '@/lib/ndisPriceGuide';

// Internal review only; never infer service dates, GST treatment or claim readiness.
export function prodaClaimRows(invoices) {
  const rows = [];
  invoices.forEach((inv) => {
    const lines = parseLineItems(inv.line_items);
    lines.forEach((line) => {
      rows.push({
        claim_reference: inv.invoice_number || '',
        participant_name: inv.participant_name || '',
        ndis_number: inv.ndis_number || '',
        service_date: line.service_date || '',
        support_item_code: line.code || '',
        support_item_description: line.description || '',
        unit: line.unit || '',
        quantity: line.qty ?? '',
        unit_price: line.unit_price ?? '',
        line_amount: lineAmount(line),
        review_status: 'Not validated for submission',
        biller_type: inv.biller_type || '',
        payment_status: inv.paid_date ? 'Paid' : (inv.status || ''),
      });
    });
  });
  return rows;
}

const COLUMNS = [
  { key: 'claim_reference', label: 'Invoice Reference' },
  { key: 'participant_name', label: 'Participant Name' },
  { key: 'ndis_number', label: 'NDIS Number' },
  { key: 'service_date', label: 'Service Date' },
  { key: 'support_item_code', label: 'Support Item Code' },
  { key: 'support_item_description', label: 'Support Item Description' },
  { key: 'unit', label: 'Unit' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'unit_price', label: 'Unit Price' },
  { key: 'line_amount', label: 'Invoice Line Amount' },
  { key: 'review_status', label: 'Review Status' },
  { key: 'biller_type', label: 'Biller Type' },
  { key: 'payment_status', label: 'Payment Status' },
];

// Only invoices that have been issued can be claimed. Drafts and approved-but-unsent invoices
// are never included, so an unchecked invoice cannot end up in a bulk claim to the NDIA.
export const PRODA_CLAIMABLE_STATUSES = ['Sent', 'Paid', 'Overdue'];

// Exports every issued invoice (uncapped via the cursor helper) as a review-only CSV.
// Returns the number of invoices exported; no file is downloaded when there are none.
export default async function exportProdaClaims(entity) {
  const issued = await fetchAllRecords(entity, { status: { $in: PRODA_CLAIMABLE_STATUSES } }, '-issue_date');
  const claimable = issued.filter((inv) => PRODA_CLAIMABLE_STATUSES.includes(inv.status));
  if (!claimable.length) return 0;
  const rows = prodaClaimRows(claimable);
  if (!rows.length) return 0;
  downloadCsv('Invoice-Line-Review-NOT-FOR-UPLOAD.csv', COLUMNS, rows);
  return claimable.length;
}
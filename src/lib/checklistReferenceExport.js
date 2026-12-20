import { jsPDF } from 'jspdf';
import { downloadCsv } from '@/lib/csvExport';

export const checklistReferenceRows = record => [
  { field: 'Document', value: 'REFERENCE ONLY — independent review required' },
  { field: 'Record ID', value: record.id },
  { field: 'Title', value: record.title },
  { field: 'Category', value: record.category },
  { field: 'Recorded status (unverified)', value: record.status },
  { field: 'Recorded outcome (unverified)', value: record.outcome },
  { field: 'Participant', value: record.participant_name },
  { field: 'Employee', value: record.employee_name },
  { field: 'Recommendations', value: record.recommendations },
  { field: 'Actions', value: record.actions },
  { field: 'Evidence filename (not verified)', value: record.evidence_name },
  { field: 'Recorded review date', value: record.review_date },
  { field: 'Due date', value: record.due_date },
  { field: 'Recorded approval (not independently verified)', value: record.approval_status },
  ...(record.items || []).map(item => ({ field: item.done ? 'Item checked' : 'Item open', value: item.text })),
];
const htmlEscape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function safeChecklistCell(value, spreadsheet = false) {
  let cell = String(value ?? '');
  if (spreadsheet && /^[\s\u0000-\u001f]*[=+\-@]/.test(cell)) cell = "'" + cell;
  return htmlEscape(cell);
}
export function exportChecklistReference(record, format) {
  const rows = checklistReferenceRows(record);
  const filename = 'Checklist-reference-' + String(record.id || 'record').replace(/[^a-zA-Z0-9_-]/g, '');
  if (format === 'csv') return downloadCsv(filename + '.csv', [{ key: 'field', label: 'Field' }, { key: 'value', label: 'Recorded value' }], rows);
  if (format === 'pdf') {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 48;
    doc.setTextColor(10, 43, 109); doc.setFontSize(17); doc.text('Checklist reference', 40, y); y += 28;
    doc.setFontSize(10); doc.setTextColor(30, 41, 59);
    for (const row of rows) {
      for (const line of doc.splitTextToSize(row.field + ': ' + String(row.value ?? 'Not recorded'), 515)) {
        if (y > 790) { doc.addPage(); y = 45; }
        doc.text(line, 40, y); y += 15;
      }
      y += 6;
    }
    return doc.save(filename + '.pdf');
  }
  if (!['word', 'excel'].includes(format)) throw new Error('Unknown export format.');
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><h1>Checklist reference</h1><table border="1">' + rows.map(row => '<tr><th>' + safeChecklistCell(row.field) + '</th><td>' + safeChecklistCell(row.value, format === 'excel') + '</td></tr>').join('') + '</table></body></html>';
  const url = URL.createObjectURL(new Blob([html], { type: format === 'word' ? 'application/msword' : 'application/vnd.ms-excel' }));
  const a = document.createElement('a'); a.href = url; a.download = filename + (format === 'word' ? '.doc' : '.xls'); a.click(); URL.revokeObjectURL(url);
}

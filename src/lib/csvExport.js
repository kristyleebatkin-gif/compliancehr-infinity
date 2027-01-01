import { CLIENT_ENTITY_SCOPE, tenantContextError } from './clientTenantEpoch.js';

/**
 * Small CSV export helper for register downloads.
 */
export function buildCsv(columns, rows) {
  const escape = (value) => {
    let text = value === undefined || value === null ? '' : String(value);
    // Spreadsheet applications execute formula-looking text even in quoted CSV.
    // Keep actual numeric values numeric, including negative amounts.
    if (typeof value === 'string' && (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text))) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [
    columns.map((c) => escape(c.label ?? c)).join(','),
    ...rows.map((row) => columns.map((c) => escape(row[c.key])).join(',')),
  ].join('\n');
}

// Pulls every matching record across pages (cursor loop) so register exports
// are never silently capped at a fixed limit.
export async function fetchAllRecords(entity, query = {}, sort = '-created_date', pageSize = 500, projection = undefined) {
  if(!entity||typeof entity.filter!=='function'||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>500)throw new Error('Invalid export page request.');
  const stableQuery=structuredClone(query);
  if(projection!==undefined&&(!Array.isArray(projection)||projection.some(field=>typeof field!=='string'||!field.trim())))throw new Error('Invalid export projection.');
  const fields=projection===undefined?undefined:[...new Set([...projection,'id'])];
  const readScope=entity[CLIENT_ENTITY_SCOPE];
  const scope=typeof readScope==='function'?readScope():null;
  const check=()=>{if(typeof readScope==='function'&&readScope()!==scope)throw tenantContextError();};
  const rows=[],seenIds=new Set(),seenCursors=new Set();
  let cursor;
  // A bounded read can fail, but must never return a falsely complete export.
  for(let index=0;index<200;index++){
    check();
    const page=await entity.filter(stableQuery,{sort,limit:pageSize,...(fields?{fields}:{}),...(cursor?{cursor}:{})});
    check();
    if(!page||!Array.isArray(page.items)||page.items.length>pageSize||typeof page.has_more!=='boolean')throw new Error('Invalid export page; no complete export was produced.');
    for(const row of page.items){
      if(typeof row?.id!=='string'||!row.id.trim()||seenIds.has(row.id))throw new Error('Invalid or repeated record ID; no complete export was produced.');
      seenIds.add(row.id);rows.push(row);
    }
    if(!page.has_more){
      if(page.next_cursor!==null&&page.next_cursor!==undefined)throw new Error('Inconsistent final export cursor.');
      check();return rows;
    }
    cursor=page.next_cursor;
    if(typeof cursor!=='string'||!cursor.trim()||seenCursors.has(cursor))throw new Error('Invalid or repeated export page cursor.');
    seenCursors.add(cursor);
  }
  throw new Error('The record list exceeded the safe pagination limit; no complete export was produced.');
}

export function downloadCsv(filename, columns, rows) {
  const csv = buildCsv(columns, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
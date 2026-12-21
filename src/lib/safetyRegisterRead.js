// Complete bounded register read. A partial response cannot support a count or export.
export async function readSafetyRegister(dao, query = {}, sort = '-created_date', fields) {
  const rows = [], ids = new Set(), cursors = new Set();
  let cursor;
  for (let i = 0; i < 40; i++) {
    const page = await dao.filter(query, { sort, limit: 100, ...(fields ? { fields } : {}), ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(page?.items)) throw new Error('Register unavailable.');
    for (const item of page.items) {
      if (!item?.id || ids.has(item.id)) throw new Error('Duplicate or malformed register entry.');
      ids.add(item.id); rows.push(item);
    }
    if (!page.next_cursor) {
      if (page.has_more) throw new Error('Incomplete register response.');
      return rows;
    }
    if (typeof page.next_cursor !== 'string' || cursors.has(page.next_cursor)) throw new Error('Invalid register cursor.');
    cursor = page.next_cursor; cursors.add(cursor);
  }
  throw new Error('Register exceeds the safe read limit.');
}

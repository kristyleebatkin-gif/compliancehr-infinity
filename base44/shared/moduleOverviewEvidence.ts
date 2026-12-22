// A successful source response is not automatically a valid count.
export const validModuleCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

type Bucket = { total: number | null; breakdown: { label: string; count: number }[]; counts: Record<string, number>; failed: boolean; grouped: boolean; hasAggregate: boolean };
type Job = { index: number; kind: string; field?: string; entity?: string };
export function newModuleBucket(grouped: boolean): Bucket {
  return { total: null, breakdown: [], counts: {}, failed: false, grouped, hasAggregate: false };
}

export function recordModuleRead(bucket: Bucket, job: Job, result: PromiseSettledResult<unknown>) {
  if (result.status !== 'fulfilled') { bucket.failed = true; return; }
  const value = result.value;
  if (job.kind === 'agg') {
    const response = value as { rows?: unknown[]; next_cursor?: unknown; truncated?: boolean; has_more?: boolean } | null;
    if (!response || !Array.isArray(response.rows) || response.next_cursor || response.truncated || response.has_more === true) { bucket.failed = true; return; }
    const rows: {label: string; count: number}[] = [];
    const labels = new Set<string>();
    for (const candidate of response.rows) {
      if (!candidate || typeof candidate !== 'object') { bucket.failed = true; return; }
      const row = candidate as Record<string, unknown>;
      if (!validModuleCount(row.count)) { bucket.failed = true; return; }
      const label = String(row[job.field || ''] ?? 'Unspecified');
      if (labels.has(label)) { bucket.failed = true; return; }
      labels.add(label);
      rows.push({ label, count: row.count });
    }
    bucket.breakdown = rows;
    bucket.hasAggregate = true;
  } else if (!validModuleCount(value)) {
    bucket.failed = true;
  } else if (job.kind === 'count') {
    bucket.total = value;
  } else if (job.kind === 'count2' && job.entity) {
    bucket.counts[job.entity] = value;
  } else {
    bucket.failed = true;
  }
}

// A separate primary count prevents silent partial/truncated grouping results from
// being treated as a complete historical snapshot. Concurrent data changes can
// also make the reads disagree; in that case retry rather than invent a total.
export function completeModuleRead(bucket: Bucket, additional: string[] = []) {
  const groupedTotal = bucket.breakdown.reduce((sum, item) => sum + item.count, 0);
  const verified = !bucket.failed && validModuleCount(bucket.total)
    && (!bucket.grouped || (bucket.hasAggregate && validModuleCount(groupedTotal) && groupedTotal === bucket.total))
    && additional.every(entity => validModuleCount(bucket.counts[entity]));
  return verified
    ? { scan_state: 'verified', total: bucket.total, breakdown: bucket.breakdown, counts: bucket.counts }
    : { scan_state: 'unavailable', total: null, breakdown: [], counts: {} };
}

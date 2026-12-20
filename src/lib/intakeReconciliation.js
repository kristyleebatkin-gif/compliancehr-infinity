// An NDIS number is a candidate identifier, not proof that an individual referral migrated.
export function summarizeLegacyIntake(legacy, canonical) {
  const ndis = (x) => String(x?.ndis_number || '').trim().replace(/\s/g, '');
  const valid = (id) => /^\d{9}$/.test(id);
  const canonicalCounts = new Map(), legacyCounts = new Map();
  for (const row of canonical) {
    const id = ndis(row);
    if (row.intake_type === 'Participant' && valid(id)) canonicalCounts.set(id, (canonicalCounts.get(id) || 0) + 1);
  }
  for (const row of legacy) {
    const id = ndis(row);
    if (valid(id)) legacyCounts.set(id, (legacyCounts.get(id) || 0) + 1);
  }
  const possibleMatches = legacy.filter((row) => {
    const id = ndis(row);
    return valid(id) && legacyCounts.get(id) === 1 && canonicalCounts.get(id) === 1;
  }).length;
  return { legacyCount: legacy.length, canonicalCount: canonical.length, possibleMatches, needsReview: legacy.length - possibleMatches };
}

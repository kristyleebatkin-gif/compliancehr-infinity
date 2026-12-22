// Evidence interpretation only: no statutory deadline calculation or regulator submission.
// The existing SIRS schema defaults to Not Applicable / false. Those legacy values
// cannot distinguish a reviewed non-reportable decision from an untouched record.
const NDIS_TYPES = new Set([
  'Death', 'Serious injury', 'Abuse or neglect', 'Unlawful sexual or physical contact',
  'Sexual misconduct or grooming', 'Unauthorised restrictive practice', 'Other reportable incident',
]);
const SIRS_PRIORITIES = new Set(['Priority 1 - 24 Hours', 'Priority 2 - 30 Days']);

// Historically incident forms save local Brisbane wall-clock values. Zoned ISO values
// are also accepted, but a missing, malformed or future timestamp is not notice evidence.
function notificationInstant(value) {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) return NaN;
  const [, year, month, day, hour, minute, second = '0', zone] = match;
  const probe = new Date(Date.UTC(+year, +month - 1, +day, +hour, +minute, +second));
  if (probe.getUTCFullYear() !== +year || probe.getUTCMonth() !== +month - 1 ||
      probe.getUTCDate() !== +day || probe.getUTCHours() !== +hour ||
      probe.getUTCMinutes() !== +minute || probe.getUTCSeconds() !== +second) return NaN;
  return Date.parse(zone ? value : value + '+10:00');
}

export function incidentNotificationEvidence(incident = {}, now = Date.now()) {
  const assessed = typeof incident.reportability_decision_reasons === 'string' && incident.reportability_decision_reasons.trim().length > 0;
  const ndis = incident.requires_ndis_report === true && NDIS_TYPES.has(incident.reportable_incident_type) && assessed
    ? 'reportable'
    : incident.requires_ndis_report === false && incident.reportable_incident_type === 'Not reportable' && assessed
      ? 'not_reportable' : 'unconfirmed';
  const sirs = incident.sirs_reportable === true && SIRS_PRIORITIES.has(incident.sirs_priority)
    ? 'reportable' : 'unconfirmed';
  const channel = (decision, timestamp) => {
    const instant = notificationInstant(timestamp);
    const noticeRecorded = Number.isFinite(instant) && instant <= now;
    const label = decision === 'reportable'
      ? noticeRecorded ? 'Reportable — notice time recorded' : 'Reportable — notice time not evidenced'
      : decision === 'not_reportable' ? 'Recorded as not reportable'
        : noticeRecorded ? 'Assessment not evidenced — notice time recorded' : 'Assessment not evidenced';
    return { decision, noticeRecorded, label, complete: decision === 'reportable' && noticeRecorded || decision === 'not_reportable' };
  };
  const ndisEvidence = channel(ndis, incident.initial_notified_at);
  const sirsEvidence = channel(sirs, incident.sirs_notified_at);
  return { ndis: ndisEvidence, sirs: sirsEvidence, complete: ndisEvidence.complete && sirsEvidence.complete };
}

export function brisbaneNotificationInput(value) {
  const instant = notificationInstant(value);
  if (!Number.isFinite(instant)) return '';
  // Brisbane uses UTC+10 year-round; format for a datetime-local input.
  return new Date(instant + 10 * 3600000).toISOString().slice(0, 16);
}

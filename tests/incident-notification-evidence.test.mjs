import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brisbaneNotificationInput, incidentNotificationEvidence } from '../src/lib/incidentNotificationEvidence.js';

const now = Date.parse('2026-12-22T10:00:00Z');
const dual = {
  requires_ndis_report: true,
  reportable_incident_type: 'Serious injury',
  reportability_decision_reasons: 'Reviewed by authorised manager.',
  sirs_reportable: true,
  sirs_priority: 'Priority 1 - 24 Hours',
};
test('dual-regime review cannot complete when only one notice time is recorded', () => {
  for (const key of ['initial_notified_at', 'sirs_notified_at']) {
    const result = incidentNotificationEvidence({ ...dual, [key]: '2026-12-22T12:00' }, now);
    assert.equal(result.complete, false);
    assert.equal(result.ndis.noticeRecorded, key === 'initial_notified_at');
    assert.equal(result.sirs.noticeRecorded, key === 'sirs_notified_at');
  }
});
test('both valid recorded notice times support this evidence step only', () => {
  const result = incidentNotificationEvidence({
    ...dual, initial_notified_at: '2026-12-22T12:00', sirs_notified_at: '2026-12-22T02:30:00Z',
  }, now);
  assert.equal(result.complete, true);
  assert.match(result.ndis.label, /notice time recorded/);
  assert.match(result.sirs.label, /notice time recorded/);
});
test('legacy false / Not Applicable defaults do not prove non-reportability', () => {
  const result = incidentNotificationEvidence({
    requires_ndis_report: false, reportable_incident_type: 'Not assessed',
    sirs_reportable: false, sirs_priority: 'Not Applicable',
  }, now);
  assert.equal(result.ndis.decision, 'unconfirmed');
  assert.equal(result.sirs.decision, 'unconfirmed');
  assert.equal(result.complete, false);
});
test('explicit NDIS non-reportability and reasons do not silently decide SIRS', () => {
  const result = incidentNotificationEvidence({
    requires_ndis_report: false, reportable_incident_type: 'Not reportable',
    reportability_decision_reasons: 'Review recorded.', sirs_reportable: false, sirs_priority: 'Not Applicable',
  }, now);
  assert.equal(result.ndis.decision, 'not_reportable');
  assert.equal(result.sirs.decision, 'unconfirmed');
  assert.equal(result.complete, false);
});
test('inconsistent flags, missing NDIS decision reasons, or unconfirmed SIRS priority require further assessment', () => {
  const result = incidentNotificationEvidence({
    ...dual, requires_ndis_report: false, sirs_priority: 'Not Applicable',
    initial_notified_at: '2026-12-22T12:00', sirs_notified_at: '2026-12-22T12:00',
  }, now);
  assert.equal(result.ndis.decision, 'unconfirmed');
  assert.equal(result.sirs.decision, 'unconfirmed');
  assert.equal(result.complete, false);
  assert.equal(incidentNotificationEvidence({...dual, reportability_decision_reasons: ''},now).ndis.decision, 'unconfirmed');
});
test('malformed, impossible and future times are not evidence; zoned timestamps can display in Brisbane inputs', () => {
  for (const value of ['2026-12-22', 'not a timestamp', '2026-02-30T12:30', '2026-12-22T25:00', '2026-12-22T21:00']) {
    assert.equal(incidentNotificationEvidence({...dual, initial_notified_at: value},now).ndis.noticeRecorded, false, value);
  }
  assert.equal(brisbaneNotificationInput('2026-12-22T02:30:00Z'), '2026-12-22T12:30');
  assert.equal(brisbaneNotificationInput('2026-12-22T12:30'), '2026-12-22T12:30');
});
test('form, details and chain use the same evidence helper and existing reviewer boundary', () => {
  const form = readFileSync('src/pages/IncidentForm.jsx', 'utf8');
  const detail = readFileSync('src/pages/IncidentDetail.jsx', 'utf8');
  const chain = readFileSync('src/components/incidents/StatutoryIncidentLifecycleChain.jsx', 'utf8');
  for (const source of [form, detail, chain]) assert.match(source, /incidentNotificationEvidence\(/);
  assert.match(form, /'sirs_priority','sirs_notified_at'\]/);
  assert.match(form, /fields\.slice\(fields\.indexOf\('requires_ndis_report'\)\)/);
  assert.match(form, /set\('sirs_notified_at', e\.target\.value\)/);
  assert.match(detail, /item\.sirs_notified_at/);
  assert.match(chain, /step2Done = notification\.complete/);
});

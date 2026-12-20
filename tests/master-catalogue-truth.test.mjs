import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MASTER_17_AUDIT_CATEGORIES, MASTER_98_DOCUMENTS, MASTER_DEVELOPMENT_REGISTER, BASE44_15_VERIFICATION_CHECKS, buildAll356Checkpoints } from '../src/lib/masterControlAndAuditData.js';

test('all 356 checkpoint references are preserved; category counts never certify individual evidence', () => {
  const counts = Object.fromEntries(MASTER_17_AUDIT_CATEGORIES.map(category => [category.evidenceKey, 99]));
  for (const input of [{}, counts, Object.fromEntries(Object.keys(counts).map(key => [key, 0]))]) {
    const rows = buildAll356Checkpoints(input);
    assert.equal(rows.length, 356);
    assert.equal(new Set(rows.map(row => row.id)).size, 356);
    assert.equal(rows.filter(row => row.hasOperationalEvidence).length, 0);
    assert.ok(rows.every(row => row.assessmentResult.includes('review') || row.assessmentResult.includes('unavailable')));
  }
  assert.equal(buildAll356Checkpoints({})[0].evidenceCount, null);
});
test('98 draft templates have no fabricated approval, dates, or published status, and checkpoint references are reciprocal', () => {
  assert.equal(MASTER_98_DOCUMENTS.length, 98);
  const checkpoints = buildAll356Checkpoints();
  for (const doc of MASTER_98_DOCUMENTS) {
    assert.equal(doc.approvedBy, '');
    assert.equal(doc.issueDate, '');
    assert.equal(doc.reviewDate, '');
    assert.match(doc.status, /Draft/);
    const linked = checkpoints.filter(row => row.requiredDocCode === doc.code).map(row => row.id);
    assert.deepEqual(doc.linkedCheckpoints, linked);
  }
});
test('31 development requirements and 15 verification instructions are not pre-certified', () => {
  assert.equal(MASTER_DEVELOPMENT_REGISTER.length, 31);
  assert.ok(MASTER_DEVELOPMENT_REGISTER.every(row => row.completion_status === 'Verification required'));
  assert.equal(BASE44_15_VERIFICATION_CHECKS.length, 15);
  assert.ok(BASE44_15_VERIFICATION_CHECKS.every(row => row.state === 'Open'));
});
test('executive catalogue cannot mark controls passed locally, fabricate management approval, or resolve incidents with a quick approve', () => {
  const source = fs.readFileSync(new URL('../src/components/operations/InfinityControlCentreMasterSuite.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /score:\s*100|chr_mgmt_acceptance_signed|handleQuickApprove|setChkOverrides|handleVerifyCheckpointEvidence|status:\s*'Resolved'|status:\s*'Active'/);
  assert.match(source, /status: 'Draft'/);
  assert.match(source, /declarationAccepted: false/);
  assert.match(source, /vehicleSafetyChecked: ''/);
  assert.match(source, /count\(\{ tenant_id: tenantId \}\)/);
  assert.match(source, /No independent verification or shift sign-off/);
  assert.doesNotMatch(source, /ShiftNote\.create/);
});

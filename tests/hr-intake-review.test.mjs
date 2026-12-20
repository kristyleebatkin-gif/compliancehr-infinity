import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { summarizeLegacyIntake } from '../src/lib/intakeReconciliation.js';
import { certificateReviewPayload } from '../src/lib/certificateReview.js';
import { statusTone } from '../src/lib/statusStyles.js';
const source = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('legacy intake identity matching is conservative; names and duplicate NDIS IDs cannot establish migration', () => {
  const legacy = [{ ndis_number: '123456789' }, { ndis_number: '111111111' }, { ndis_number: '111111111' }, { participant_name: 'Same Name' }, { ndis_number: '234567890' }];
  const canonical = [{ ndis_number: '123 456 789', intake_type: 'Participant' }, { ndis_number: '111111111', intake_type: 'Participant' }, { applicant_name: 'Same Name', intake_type: 'Participant' }, { ndis_number: '234567890', intake_type: 'Employee' }];
  assert.deepEqual(summarizeLegacyIntake(legacy, canonical), { legacyCount: 5, canonicalCount: 4, possibleMatches: 1, needsReview: 4 });
  assert.doesNotMatch(source('src/components/intake/CanonicalIntakeConsolidationBar.jsx'), /bulkCreate|100% Consolidated|Zero Duplicate Orphans/);
});

const reviewer = { id: 'reviewer', role: 'Compliance Manager', email: 'r@example.test' };
const staff = { id: 'staff', full_name: 'Learner', linked_user_id: 'learner' };
const form = { staff_id: 'staff', module_title: 'Skill', status: 'Current', certificate_number: 'ABC-123', issued_by: 'External issuer', issue_date: '2026-01-01', expiry_date: '2027-01-30', score: 0 };
const today = '2026-12-20';
test('pending review does not generate issued certificate fields, dates or score', () => {
  const pending = certificateReviewPayload({ ...form, status: 'Pending Verification' }, staff, reviewer, false, '', null, today);
  assert.equal(pending.status, 'Pending Verification');
  for (const key of ['certificate_number', 'issued_by', 'issue_date', 'expiry_date', 'score']) assert.equal(pending[key], undefined);
  assert.match(statusTone('Pending Verification'), /amber/);
});
test('manual review requires authorised independent reviewer, actual dates, evidence and declaration', () => {
  assert.throws(() => certificateReviewPayload(form, staff, { ...reviewer, role: 'Support Worker' }, true, 'actual record', null, today), /authorised/);
  assert.throws(() => certificateReviewPayload(form, staff, { ...reviewer, id: 'learner' }, true, 'actual record', null, today), /different/);
  assert.throws(() => certificateReviewPayload(form, staff, reviewer, false, '', null, today), /evidence/);
  assert.throws(() => certificateReviewPayload({ ...form, expiry_date: '2026-12-20' }, staff, reviewer, true, 'actual record', null, today), /Expiring Soon/);
  assert.throws(() => certificateReviewPayload({ ...form, issue_date: '2026-02-30' }, staff, reviewer, true, 'actual record', null, today), /valid expiry/);
  const reviewed = certificateReviewPayload(form, staff, reviewer, true, 'EVID-123 actual source', null, today);
  assert.equal(reviewed.score, 0);
  assert.match(reviewed.notes, /reviewer.*EVID-123/);
});
test('practice, intake observations and vault topic counts cannot self-certify or claim verification', () => {
  const learner = source('src/components/training/LmsLearner.jsx');
  assert.doesNotMatch(learner, /ProfessionalCertificate|generateCertificate|TrainingCompletion\.create/);
  assert.match(learner, /requestReview/);
  assert.doesNotMatch(source('src/components/training/MasterSkillsAndInstructionsStudio.jsx'), /TrainingCompletion\.create|Certificate\.create/);
  assert.doesNotMatch(source('src/components/intake/IntakeCaseWorkflow.jsx'), /TrainingCompletion\.create/);
  assert.doesNotMatch(source('base44/functions/myStaffIntakeDocuments/entry.ts'), /TrainingCompletion\.create/);
  const vault = source('src/components/documents/StandardsEvidenceGapStrip.jsx');
  assert.doesNotMatch(vault, /zero overdue gaps|\}% Current|>\s*Verified\s*</);
  assert.match(vault, /readDashboardCollection/);
  assert.match(source('src/components/hr/ShorelineCommandCenter.jsx'), /Not workforce compliance or live recognition/);
});
test('low privilege direct certificate and completion create/update routes removed', () => {
  for (const entity of ['Certificate', 'TrainingCompletion']) {
    const { rls } = JSON.parse(source('base44/entities/' + entity + '.jsonc'));
    for (const action of ['create', 'update']) assert.doesNotMatch(JSON.stringify(rls[action]), /"role":"(?:Support Worker|Participant)"/);
  }
});

import { assertEquals } from 'jsr:@std/assert@1';
import { buildParticipantJourney, isParticipantSelf } from '../../base44/shared/participantJourney.ts';

const today = '2026-12-23';
const empty = { profile: { created_date: '2026-12-01T00:00:00Z' }, documents: [], reviews: [], plans: [], emergency: [], buddyShifts: 0, upcoming: 0, goals: 0 };
const step = (input: any, key: string) => buildParticipantJourney({ ...empty, ...input }, today).find((s: any) => s.key === key)!;

Deno.test('a new participant starts with nothing marked done', () => {
  assertEquals(buildParticipantJourney(empty, today).filter((s: any) => s.state === 'done').length, 0);
  assertEquals(step({}, 'agreement').detail, 'Still needed: Service agreement, NDIS plan.');
});
Deno.test('requested, missing, rejected and expired documents do not count as on file', () => {
  for (const status of ['Missing', 'Requested', 'Expired']) assertEquals(step({ documents: [{ document_type: 'Individual Risk Assessment', status }] }, 'risk').state, 'todo');
  assertEquals(step({ documents: [{ document_type: 'Individual Risk Assessment', status: 'Received', review_outcome: 'Rejected' }] }, 'risk').state, 'todo');
  assertEquals(step({ documents: [{ document_type: 'Individual Risk Assessment', status: 'Verified' }] }, 'risk').state, 'done');
});
Deno.test('an emergency plan past its review date needs action', () => {
  assertEquals(step({ emergency: [{ doc_type: 'Participant Personal Emergency Plan', next_review_date: '2026-10-01' }] }, 'emergency').state, 'todo');
  assertEquals(step({ emergency: [{ doc_type: 'Participant Personal Emergency Plan', next_review_date: '2027-10-01' }] }, 'emergency').state, 'done');
  assertEquals(step({ emergency: [{ doc_type: 'Evacuation Plan', next_review_date: '2027-10-01' }] }, 'emergency').state, 'todo');
});
Deno.test('file reviews fall due every three months', () => {
  assertEquals(step({}, 'review').detail, 'First review due 2027-03-01.');
  assertEquals(step({ reviews: [{ status: 'Completed', review_date: '2026-08-01' }] }, 'review').state, 'todo');
  assertEquals(step({ reviews: [{ status: 'Completed', review_date: '2026-11-30' }] }, 'review').detail, 'Next review due 2027-02-28.');
  assertEquals(step({ profile: {} }, 'review').state, 'todo');
});
Deno.test('only an active care plan counts, and its review date is respected', () => {
  assertEquals(step({ plans: [{ status: 'Draft' }] }, 'care').state, 'todo');
  assertEquals(step({ plans: [{ status: 'Active', review_due: '2027-06-01' }] }, 'care').state, 'done');
  assertEquals(step({ plans: [{ status: 'Active', review_due: '2026-06-01' }] }, 'care').state, 'todo');
});
Deno.test('a participant is always matched to their own record, whatever is asked for', () => {
  assertEquals(isParticipantSelf({ role: 'Participant' }), true);
  assertEquals(isParticipantSelf({ role: 'Team Leader' }), false);
});

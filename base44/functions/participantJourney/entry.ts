import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { hasApprovedAccess } from '../../shared/appAccess.ts';
import { buildParticipantJourney, isParticipantSelf } from '../../shared/participantJourney.ts';

const STAFF_VIEW = ['admin', 'Provider Administrator', 'Management', 'Compliance Manager', 'Compliance Administrator', 'Administration', 'Team Leader'];

async function everything(entity: any, query: any, fields: string[]) {
  const rows: any[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await entity.filter(query, { limit: 200, fields, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(result?.items)) throw new Error('Records could not be read.');
    rows.push(...result.items);
    if (!result.has_more) return rows;
    cursor = result.next_cursor;
  }
  throw new Error('Too many records to check.');
}

// Read only. A participant always gets their own record; anything they ask for is ignored.
// Staff must hold a role that can already read the participant's profile.
export default perBusiness(async function (req: Request) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 });
    const self = isParticipantSelf(user);
    if (!hasApprovedAccess(user) || (!self && !STAFF_VIEW.includes(user.role))) return Response.json({ error: 'You do not have access to this participant.' }, { status: 403 });
    const { participant_id } = await req.json().catch(() => ({}));
    const entities = base44.asServiceRole.entities;

    let person: any = null;
    if (self) {
      const page = await entities.ParticipantProfile.filter({ email: user.email }, { limit: 2 });
      if (page.items?.length !== 1) return Response.json({ error: 'Ask your support team to link one participant profile to your account.' }, { status: 409 });
      person = page.items[0];
    } else {
      if (typeof participant_id !== 'string' || !/^[a-f0-9]{24}$/i.test(participant_id)) return Response.json({ error: 'Choose a participant.' }, { status: 400 });
      person = await base44.entities.ParticipantProfile.get(participant_id).catch(() => null);
    }
    if (!person?.id) return Response.json({ error: 'Participant not found.' }, { status: 404 });

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane' }).format(new Date());
    // Goals are stored by name, so they are only shown when that name belongs to one person.
    const nameIsUnique = await entities.ParticipantProfile.count({ full_name: person.full_name }) === 1;
    const [documents, reviews, plans, emergency, buddyShifts, upcoming, goals] = await Promise.all([
      everything(entities.ParticipantDocument, { participant_id: person.id }, ['title', 'document_type', 'expiry_date', 'status', 'review_outcome']),
      everything(entities.ParticipantReview, { participant_id: person.id }, ['review_date', 'status']),
      everything(entities.CarePlan, { participant_id: person.id }, ['plan_type', 'status', 'review_due', 'end_date']),
      everything(entities.EmergencyDocument, { participant_id: person.id }, ['title', 'doc_type', 'next_review_date']),
      entities.ParticipantShiftDetail.count({ participant_id: person.id, shift_type: { $in: ['Buddy Shift', 'Training Shift'] }, status: { $nin: ['Cancelled', 'No-Show'] } }),
      entities.ParticipantShiftDetail.count({ participant_id: person.id, archived: { $ne: true }, shift_date: { $gte: today }, status: { $nin: ['Cancelled', 'No-Show', 'Completed'] } }),
      nameIsUnique ? everything(entities.Goal, { participant_name: person.full_name }, ['goal', 'category', 'progress', 'status', 'target_date']) : Promise.resolve([]),
    ]);
    const steps = buildParticipantJourney({ profile: person, documents, reviews, plans, emergency, buddyShifts, upcoming, goals: goals.filter((g: any) => g.status === 'In Progress').length }, today);
    return Response.json({ ok: true, steps, ...(self ? { goals } : {}) });
  } catch (error) {
    console.error('participantJourney failed', error);
    return Response.json({ error: 'The checklist could not be loaded. Try again.' }, { status: 500 });
  }
});

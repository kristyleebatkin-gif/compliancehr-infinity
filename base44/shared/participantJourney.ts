// Works out where one participant's file is up to, using only records already on file.
// "Done" means a current record exists. It does not judge whether the record is sufficient.
import { addDays, checkItems, text } from './workerJourney.ts';

const NEEDED: Record<string, [string, RegExp][]> = {
  intake: [['Intake form', /participant intake form|intake assessment/i]],
  agreement: [['Service agreement', /service agreement/i], ['NDIS plan', /ndis plan/i]],
  consents: [['Consent to share information', /consent to share|information sharing/i], ['Audit consent', /consent for audits|audit consent/i]],
  welcome: [['Participant handbook or welcome orientation', /handbook|welcome|orientation/i]],
  meet: [['Meet and greet', /meet (and|&) greet/i]],
  emergency: [['Personal emergency plan', /personal emergency/i]],
  risk: [['Risk assessment', /risk assessment/i]],
  care: [['Care or support plan', /care plan|support plan/i]],
};
const EXTRA_NEEDS: [string, RegExp][] = [['behaviour support', /behaviou?r support/i], ['mealtime', /mealtime/i], ['medication', /medication/i], ['advocate', /advoca/i]];

export const isParticipantSelf = (user: any) => user?.role === 'Participant';

function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

export function buildParticipantJourney(input: any, today: string) {
  const { profile = {}, documents = [], reviews = [], plans = [], emergency = [], buddyShifts = 0, upcoming = 0, goals = 0 } = input;
  const records = [
    ...documents.filter((r: any) => !['Missing', 'Requested', 'Expired'].includes(text(r.status)) && !['Rejected', 'Expired', 'Changes Required'].includes(text(r.review_outcome)))
      .map((r: any) => ({ label: `${text(r.document_type)} ${text(r.title)}`, expiry: text(r.expiry_date) })),
    ...emergency.map((r: any) => ({ label: `${text(r.doc_type)} ${text(r.title)}`, expiry: text(r.next_review_date) })),
    ...plans.filter((r: any) => r.status === 'Active').map((r: any) => ({ label: `Care plan ${text(r.plan_type)}`, expiry: text(r.review_due) || text(r.end_date) })),
  ];
  const step = (key: string, state: string, detail: string) => ({ key, state, detail });
  const needed = (key: string) => step(key, ...(Object.values(checkItems(NEEDED[key], records, today)) as [string, string]));

  const personal = ([['phone', 'phone'], ['address', 'address'], ['date_of_birth', 'date of birth'], ['ndis_number', 'NDIS number'], ['emergency_contact', 'emergency contact'], ['emergency_contact_phone', 'emergency contact phone']] as const)
    .filter(([field]) => !text(profile[field])).map(([, label]) => label);
  const extra = EXTRA_NEEDS.filter(([, pattern]) => records.some((r) => pattern.test(r.label))).map(([label]) => label);

  const last = reviews.filter((r: any) => r.status === 'Completed' && text(r.review_date)).map((r: any) => text(r.review_date)).sort().pop();
  const from = last || text(profile.created_date).slice(0, 10);
  const due = from ? addMonths(from, 3) : '';
  const review = !due ? step('review', 'todo', 'No review recorded yet.')
    : due < today ? step('review', 'todo', `Review was due ${due}.`)
    : step('review', due <= addDays(today, 30) ? 'soon' : 'info', `${last ? 'Next' : 'First'} review due ${due}.`);

  return [
    personal.length ? step('details', 'todo', `Still needed: ${personal.join(', ')}.`) : step('details', 'done', 'Complete.'),
    needed('intake'), needed('agreement'), needed('consents'),
    needed('welcome'), needed('meet'),
    buddyShifts ? step('worker-training', 'done', `${buddyShifts} buddy or training shift${buddyShifts === 1 ? '' : 's'} recorded.`) : step('worker-training', 'todo', 'No buddy or training shift recorded yet.'),
    needed('emergency'), needed('risk'), needed('care'),
    step('needs', 'info', extra.length ? `On file: ${extra.join(', ')}.` : 'Nothing extra recorded.'),
    step('goals', 'info', goals ? `${goals} goal${goals === 1 ? '' : 's'} in progress.` : 'No goals yet.'),
    step('shifts', 'info', upcoming ? `${upcoming} coming up.` : 'None booked.'),
    review,
  ];
}

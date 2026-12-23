// Works out where one worker is up to, using only records already on file.
// "Done" means a current record exists. It does not judge whether the record is genuine or sufficient.

export const text = (v: unknown) => String(v ?? '').trim();
export const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

const NEEDED: Record<string, [string, RegExp][]> = {
  intake: [
    ['Staff information form', /staff information/i],
    ['Resume', /resume|r[eé]sum[eé]/i],
  ],
  contract: [
    ['Employment contract', /contract/i],
    ['Position description', /position description/i],
  ],
  conduct: [
    ['NDIS Code of Conduct', /code of conduct/i],
    ['NDIS Practice Standards', /practice standards/i],
  ],
  licences: [
    ['NDIS Worker Screening', /worker screening/i],
    ['Blue Card or police check', /blue card|police check/i],
    ['First aid', /first aid/i],
    ['CPR', /\bcpr\b/i],
  ],
  orientation: [['Workplace orientation', /staff induction|workplace orientation|staff onboarding/i]],
  meet: [['Meet and greet', /meet (and|&) greet/i]],
};
const IDENTITY = /100 points|passport|birth certificate|medicare|driver'?s? licen[cs]e/i;
const PARTICIPANT_TRAINING = /participant.specific/i;

export function checkItems(items: [string, RegExp][], records: any[], today: string) {
  const missing: string[] = [], expired: string[] = [], soon: string[] = [];
  for (const [label, pattern] of items) {
    const found = records.filter((r) => pattern.test(r.label));
    if (!found.length) { missing.push(label); continue; }
    // The best copy wins, so a renewal replaces an old expired record.
    const best = found.some((r) => !r.expiry) ? '' : found.map((r) => r.expiry).sort().pop();
    if (best && best < today) expired.push(label);
    else if (best && best <= addDays(today, 30)) soon.push(label);
  }
  const parts = [expired.length && `Expired: ${expired.join(', ')}.`, missing.length && `Still needed: ${missing.join(', ')}.`, soon.length && `Expires within 30 days: ${soon.join(', ')}.`].filter(Boolean);
  return { state: expired.length || missing.length ? 'todo' : soon.length ? 'soon' : 'done', detail: parts.join(' ') || 'On file.' };
}

export function buildWorkerJourney(input: any, today: string) {
  const { profile = {}, documents = [], certificates = [], completions = [], modules = [], buddyShifts = 0, unconfirmed = 0, goals = 0, tasks = 0, contracts = 0, descriptions = 0, review = null } = input;
  const usable = (r: any) => !['Archived', 'Revoked', 'Pending Verification'].includes(text(r.status));
  const records = [
    ...documents.filter(usable).map((r: any) => ({ label: `${text(r.document_type)} ${text(r.title)}`, expiry: text(r.expiry_date) })),
    ...certificates.filter(usable).map((r: any) => ({ label: text(r.module_title), expiry: text(r.expiry_date) })),
    ...(contracts ? [{ label: 'Employment contract', expiry: '' }] : []),
    ...(descriptions ? [{ label: 'Position description', expiry: '' }] : []),
  ];
  const step = (key: string, state: string, detail: string) => ({ key, state, detail });
  const needed = (key: string) => step(key, ...(Object.values(checkItems(NEEDED[key], records, today)) as [string, string]));

  const personal = ([['phone', 'phone'], ['address', 'address'], ['date_of_birth', 'date of birth'], ['emergency_contact', 'emergency contact'], ['emergency_contact_phone', 'emergency contact phone']] as const)
    .filter(([field]) => !text(profile[field])).map(([, label]) => label);
  const identity = records.filter((r) => IDENTITY.test(r.label) && (!r.expiry || r.expiry >= today)).length;
  const trained = new Set([...completions, ...certificates].filter((r: any) => usable(r) && (!text(r.expiry_date) || text(r.expiry_date) >= today)).map((r: any) => r.training_module_id));
  const toLearn = modules.filter((m: any) => !trained.has(m.id));
  const specific = buddyShifts + [...completions.filter(usable), ...documents.filter(usable)].filter((r: any) => PARTICIPANT_TRAINING.test(`${text(r.module_title)} ${text(r.title)}`)).length;
  const reviewDate = text(review?.scheduled_review_date);
  const orientation = text(profile.induction_date) ? step('orientation', 'done', `Completed ${text(profile.induction_date)}.`) : needed('orientation');

  return [
    personal.length ? step('details', 'todo', `Add your ${personal.join(', ')}.`) : step('details', 'done', 'Complete.'),
    needed('intake'),
    needed('contract'),
    identity ? step('identity', 'done', `${identity} on file.`) : step('identity', 'todo', 'No current identity documents on file.'),
    needed('licences'),
    orientation,
    needed('conduct'),
    !modules.length ? step('training', 'info', 'No mandatory courses have been set yet.') : toLearn.length ? step('training', 'todo', `${modules.length - toLearn.length} of ${modules.length} done. Next: ${text(toLearn[0].title)}.`) : step('training', 'done', `All ${modules.length} done.`),
    needed('meet'),
    specific ? step('participant-training', 'done', `${specific} recorded.`) : step('participant-training', 'todo', 'Nothing recorded yet. Ask your team leader to book it.'),
    unconfirmed ? step('shifts', 'todo', `${unconfirmed} shift${unconfirmed === 1 ? '' : 's'} to confirm.`) : step('shifts', 'info', 'Nothing to confirm.'),
    step('tasks', tasks ? 'todo' : 'info', tasks ? `${tasks} open task${tasks === 1 ? '' : 's'}.` : 'No open tasks.'),
    step('development', 'info', goals ? `${goals} development goal${goals === 1 ? '' : 's'} in progress.` : 'No development goals yet.'),
    !reviewDate ? step('review', 'info', 'No review booked yet.') : reviewDate < today ? step('review', 'todo', `Was due ${reviewDate}. Contact management.`) : step('review', reviewDate <= addDays(today, 30) ? 'soon' : 'info', `Booked for ${reviewDate}.`),
  ];
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { splitAssignable, screeningProblem } from '../src/lib/rosterBulkSafety.js';
const day = '2026-12-28';
const shift = (o = {}) => ({ date: day, employee_name: 'Sam Lee', staff_profile_id: 's1', participant_name: 'P', start_time: '09:00', end_time: '11:00', status: 'Scheduled', ...o });
const tenantId = 'tenant-a';
const person = { id:'s1',tenant_id:tenantId,full_name:'Sam Lee',status:'Active' };
const verified = { id:'check-a', tenant_id:tenantId,staff_id:'s1',staff_name:'Sam Lee',record_type:'Screening Verification',screening_type:'NDIS Worker Screening', record_date:'2026-12-01',verification_date:'2026-12-01',expiry_date:'2028-01-01',status:'Verified',reviewer:'Review officer',verification_source:'Recorded clearance check',verification_reference:'synthetic-reference' };
const screened = [verified];
const ctx = (o = {}) => ({ tenantId,today:day,staffProfiles:[person],shifts: [], availability: [], leaves: [], screening: screened, ...o });

test('a clear shift keeps its worker', () => {
  const r = splitAssignable([shift()], ctx());
  assert.equal(r.shifts[0].employee_name, 'Sam Lee'); assert.equal(r.unassigned.length, 0);
});
test('a clash keeps the participant support but removes the worker and says why', () => {
  const r = splitAssignable([shift()], ctx({ shifts: [shift({ id: 'x', start_time: '10:00', end_time: '12:00' })] }));
  assert.equal(r.shifts.length, 1);
  assert.equal('employee_name' in r.shifts[0], false); assert.equal('staff_profile_id' in r.shifts[0], false);
  assert.equal(r.shifts[0].participant_name, 'P');
  assert.match(r.unassigned[0].reason, /another shift/i);
});
test('two copied shifts that clash with each other are caught', () => {
  const r = splitAssignable([shift(), shift({ start_time: '10:00', end_time: '12:00' })], ctx());
  assert.equal(r.unassigned.length, 1);
});
test('approved leave and recorded unavailability remove the worker', () => {
  const leave = splitAssignable([shift()], ctx({ leaves: [{ staff_name: 'Sam Lee', status: 'Approved', start_date: day, end_date: day }] }));
  assert.match(leave.unassigned[0].reason, /leave/i);
  const away = splitAssignable([shift()], ctx({ availability: [{ staff_name: 'Sam Lee', type: 'Unavailable', date: day, all_day: true }] }));
  assert.match(away.unassigned[0].reason, /unavailable/i);
});
test('worker screening that is missing or expires before the shift blocks, with no override', () => {
  assert.match(screeningProblem(shift(),ctx({screening:[]})), /no worker screening/i);
  assert.match(screeningProblem(shift(),ctx({screening:[{...verified,expiry_date:'2026-12-27'}]})), /expire/i);
  assert.equal(screeningProblem(shift(),ctx()), null);
  assert.equal(splitAssignable([shift()], ctx({ screening: [] })).unassigned.length, 1);
});
test('deadline or uploaded filename, wrong worker id, cross-tenant and inactive worker cannot establish eligibility', () => {
  for (const [candidate,context] of [
    [shift(),ctx({screening:[{owner:'Sam Lee',due_date:'2028-01-01'}]})],
    [shift({staff_profile_id:''}),ctx()],
    [shift(),ctx({screening:[{...verified,staff_id:'other'}]})],
    [shift(),ctx({screening:[{...verified,tenant_id:'tenant-b'}]})],
    [shift(),ctx({staffProfiles:[{...person,status:'Inactive'}]})],
    [shift({tenant_id:'tenant-b'}),ctx()],
    [shift(),ctx({staffProfiles:[person,person]})],
    [shift(),ctx({screening:[{...verified,staff_name:'Different'}]})],
  ]) assert.ok(screeningProblem(candidate,context));
});
test('verification must cover the full shift including overnight; invalid and future dates fail closed', () => {
  const expiry = {...verified,expiry_date:day};
  assert.equal(screeningProblem(shift(),ctx({screening:[expiry]})),null);
  assert.match(screeningProblem(shift({start_time:'22:00',end_time:'06:00'}),ctx({screening:[expiry]})),/expire/i);
  for (const changed of [
    {verification_date:'2027-01-01'}, {verification_date:'2026-02-30'}, {expiry_date:'2026-13-01'},
    {verification_source:''},{reviewer:''},{verification_reference:''},{status:'Draft'},
    {status:'Action Required'},{record_date:'2027-01-01'}
  ]) assert.ok(screeningProblem(shift(),ctx({screening:[{...verified,...changed}]})));
  assert.ok(screeningProblem(shift({date:'2026-02-30'}),ctx()));
});
test('latest recorded decision must be unique and cannot be overridden by an older clearance', () => {
  assert.ok(screeningProblem(shift(),ctx({screening:[verified,{...verified,id:'new',record_date:'2026-12-20',status:'Action Required'}]})));
  assert.ok(screeningProblem(shift(),ctx({screening:[verified,{...verified,id:'dup'}]})));
  assert.equal(screeningProblem(shift(),ctx({screening:[{...verified,id:'old',record_date:'2026-11-01',verification_date:'2026-11-01',status:'Expired'},verified]})),null);
});
test('unfilled shifts pass through untouched', () => {
  const open = { date: day, participant_name: 'P', start_time: '09:00', end_time: '10:00' };
  assert.deepEqual(splitAssignable([open], ctx({ screening: [] })), { shifts: [open], unassigned: [] });
});

test('unfilled shift checks find blank names as well as missing ones', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = ['src', 'base44'].flatMap((root) => readdirSync(new URL(`../${root}`, import.meta.url), { recursive: true }).filter((f) => /\.(jsx?|ts)$/.test(f)).map((f) => `../${root}/${f}`));
  const missed = files.filter((f) => /employee_name:\s*null/.test(readFileSync(new URL(f, import.meta.url), 'utf8')));
  assert.deepEqual(missed, []);
});

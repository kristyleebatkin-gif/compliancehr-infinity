import test from 'node:test';
import assert from 'node:assert/strict';
import tones, { statusTone, statusDot, ratingTone } from '../src/lib/statusStyles.js';
import { filterQuickModules, matchesModulePath } from '../src/lib/navigationPreferences.js';
import { validRosterRange, rosterCalendarDates, confirmationCounts } from '../src/lib/rostering.js';

test('status badges and dots share semantic colour families; unknowns stay neutral', () => {
  for (const [status, family] of Object.entries({ Completed: 'emerald', Verified: 'emerald', Approved: 'emerald', Pending: 'amber', Unassigned: 'amber', Expired: 'red', Missed: 'red', Revoked: 'red', Scheduled: 'violet', Reviewing: 'sky', 'Expiring Soon': 'orange', Archived: 'slate', toString: 'slate', constructor: 'slate', Unknown: 'slate' })) {
    assert.match(statusTone(status), new RegExp('bg-' + family + '-'));
    assert.match(statusDot(status), new RegExp('bg-' + family + '-'));
  }
  for (const status of Object.keys(tones)) {
    const family = statusTone(status).match(/bg-([a-z]+)-/)[1];
    assert.match(statusDot(status), new RegExp('bg-' + family + '-'));
  }
  assert.match(ratingTone.Critical, /bg-red-/);
  assert.match(ratingTone.High, /bg-orange-/);
});

test('quick apps filter only permitted modules and leave canonical input untouched', () => {
  const modules = [{ key: 'roster', label: 'Rostering', blurb: 'Plan shifts' }, { key: 'tasks', label: 'Tasks' }];
  assert.deepEqual(filterQuickModules(modules, ' SHIFTS '), [modules[0]]);
  assert.deepEqual(filterQuickModules(modules, 'participants'), []);
  assert.deepEqual(filterQuickModules(modules, ''), modules);
  assert.equal(modules.length, 2);
  assert.equal(matchesModulePath('/roster', '/rostering'), true);
});

test('calendar date ranges reject empty, reversed and impossible date inputs', () => {
  for (const range of [['', '2026-12-20'], ['2026-12-21', '2026-12-20'], ['2026-02-30', '2026-03-01'], ['2026-13-01', '2027-01-01']]) {
    assert.equal(validRosterRange(...range), false);
    assert.equal(rosterCalendarDates(...range), null);
  }
  const dates = rosterCalendarDates('2026-12-20', '2027-01-01');
  assert.equal(dates.from.getFullYear(), 2026);
  assert.equal(dates.from.getMonth(), 11);
  assert.equal(dates.from.getDate(), 20);
  assert.equal(dates.to.getDate(), 1);
  assert.equal(validRosterRange('2026-12-20', '2026-12-20'), true);
});

test('unassigned, declined and unknown confirmations are not misrepresented as confirmed or pending', () => {
  const counts = confirmationCounts([
    { employee_name: 'Worker', staff_confirmation: 'Confirmed' },
    { employee_name: 'Worker', staff_confirmation: 'Pending Confirmation' },
    { employee_name: 'Worker', staff_confirmation: 'Declined' },
    { employee_name: 'Worker' }, { employee_name: '', staff_confirmation: 'Confirmed' },
  ]);
  assert.deepEqual(counts, { confirmed: 1, pending: 1, declined: 1, unassigned: 1, unknown: 1 });
});

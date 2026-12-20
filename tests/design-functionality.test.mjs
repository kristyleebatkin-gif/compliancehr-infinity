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

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import * as rosterContract from '../src/lib/rostering.js';

const require = createRequire(import.meta.url);
const sourceRoot = new URL('../src/', import.meta.url);
function walkSource(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? walkSource(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
}
test('application-wide scan: simple icon-only buttons have an accessible name or descriptive title', () => {
  const missing = [];
  for (const file of walkSource(sourceRoot.pathname).filter(f => /\.(jsx|tsx)$/.test(f))) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
    function visit(node) {
      if (ts.isJsxOpeningElement(node) && ['button', 'Button'].includes(node.tagName.getText(sf))) {
        const named = node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && ['aria-label', 'aria-labelledby', 'title'].includes(attr.name.getText(sf)));
        const parent = node.parent;
        if (!named && ts.isJsxElement(parent)) {
          const content = parent.children.some(child => (ts.isJsxText(child) && child.getText(sf).trim()) || ts.isJsxExpression(child));
          const elements = parent.children.filter(child => ts.isJsxSelfClosingElement(child) || ts.isJsxElement(child));
          if (!content && elements.length === 1 && ts.isJsxSelfClosingElement(elements[0])) {
            missing.push(file + ':' + (sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1));
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }
  assert.deepEqual(missing, []);
});

function compileComponent(relative, mocks) {
  const source = fs.readFileSync(new URL('../' + relative, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { fileName: relative, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  Function('require', 'module', 'exports', compiled)(name => Object.hasOwn(mocks, name) ? mocks[name] : require(name), module, module.exports);
  return module.exports.default;
}
test('calendar DOM: date-string grid renders, every hidden shift can be expanded and opened, agenda works', async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.matchMedia = () => ({ matches: false });
  const root = createRoot(dom.window.document.getElementById('root'));
  t.after(async () => {
    await React.act(async () => root.unmount());
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
    dom.window.close();
  });
  const plain = ({ children, ...props }) => React.createElement('div', props, children);
  const button = ({ children, variant, size, ...props }) => React.createElement('button', props, children);
  const Calendar = compileComponent('src/components/rostering/ShiftCalendar.jsx', {
    'lucide-react': Object.fromEntries(['Plus', 'UserX', 'Check', 'AlertTriangle'].map(name => [name, () => React.createElement('span', { 'aria-hidden': true })])),
    '@/components/ui/card': { Card: plain, CardContent: plain },
    '@/components/ui/badge': { Badge: plain },
    '@/components/ui/button': { Button: button },
    '@/lib/statusStyles': { statusTone },
    '@/lib/rostering': rosterContract,
  });
  const shifts = Array.from({ length: 5 }, (_, i) => ({ id: 's'+i, date: '2026-12-20', employee_name: 'Worker'+i, participant_name: 'Fixture', start_time: '08:00', end_time: '09:00', status: 'Scheduled', staff_confirmation: 'Pending Confirmation' }));
  const opened = [];
  await React.act(async () => root.render(React.createElement(Calendar, { from: '2026-12-20', to: '2026-12-20', shifts, onAdd: () => {}, onEdit: (shift) => opened.push(shift.id), onConfirm: () => {}, myName: '' })));
  const find = (label) => [...dom.window.document.querySelectorAll('button')].find(b => b.textContent.includes(label));
  assert.equal(find('Calendar grid').getAttribute('aria-pressed'), 'true');
  assert.ok(find('Show 2 more shifts'));
  assert.equal(find('Worker4'), undefined);
  await React.act(async () => find('Show 2 more shifts').click());
  assert.ok(find('Worker4'));
  await React.act(async () => find('Worker4').click());
  assert.deepEqual(opened, ['s4']);
  await React.act(async () => find('Agenda list').click());
  assert.equal(find('Agenda list').getAttribute('aria-pressed'), 'true');
  assert.match(dom.window.document.body.textContent, /5 shifts total/);
});

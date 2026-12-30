import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewRecordSignals } from '../src/lib/recordIntelligenceReview.js';
const source=readFileSync(new URL('../src/components/operations/UniversalRecordIntelligenceRoutingSuite.jsx',import.meta.url),'utf8');
const signals=[{id:'incident',keywords:['incident','fall'],label:'Incident',routeTo:'Review'},{id:'goal',keywords:['goal','progress'],label:'Goal',routeTo:'Review'}];
test('keyword detector matches supplied text only, does not declare a fact or execute a side effect',()=>{
  assert.deepEqual(reviewRecordSignals(signals,'','').map(s=>s.detected),[false,false]);
  assert.deepEqual(reviewRecordSignals(signals,'No incident reported','Goal discussed').map(s=>s.matches),[['incident'],['goal']]);
  assert.deepEqual(reviewRecordSignals(signals,'','No keywords').map(s=>s.detected),[false,false]);
  assert.deepEqual(signals[0].keywords,['incident','fall']);
});
test('legacy universal route has no direct entity reads, writes, uploads, external sends or exports',()=>{
  assert.doesNotMatch(source,/base44\.|\.entities\.|UploadPrivateFile|exportUniversalData|goal_note_created|\.create\(|\.update\(|\.delete\(|localStorage|sessionStorage|navigator\.clipboard/);
  assert.match(source,/Review only · no automatic writes or exports/);
  assert.match(source,/No record or follow-up has been saved, sent or linked/);
  assert.doesNotMatch(source,/Jordan Taylor|consent_verified: true|pItems\[0\]|Record Saved & Routed|Routing Complete/i);
});
test('existing record catalogue and incident/goal/communications destinations are retained, navigation is role filtered',()=>{
  assert.match(source,/UNIVERSAL_28_RECORD_TYPES/);
  assert.match(source,/EXTRACTION_18_SIGNALS/);
  assert.match(source,/RECORD_LINKS\.filter\(link => can\(link.key\)\)/);
  for (const path of ['/incidents/submit','/risks/submit','/communications','/goals','/rostering','/documents']) assert.ok(source.includes(path),path);
  assert.match(source,/No match does not establish safety/);
  assert.match(source,/Opening another workspace does not transfer or save this draft/);
  assert.match(source,/recordForm\.subject, recordForm\.content\)/);
});

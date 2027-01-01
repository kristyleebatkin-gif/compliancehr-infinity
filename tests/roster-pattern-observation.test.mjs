import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rosterPatternObservation} from '../src/lib/rosterPatternObservation.js';

const shift=(extra={})=>({id:'synthetic-shift',tenant_id:'tenant-a',date:'2026-12-28',status:'Scheduled',start_time:'22:00',end_time:'06:00',break_minutes:30,employee_name:'Synthetic worker',staff_profile_id:'synthetic-staff',participant_id:'synthetic-participant',participant_name:'Synthetic participant',notes:'Sensitive private note',location:'Private address',billable_rate:150,...extra});
const observe=rows=>rosterPatternObservation(rows,'2026-12-28','tenant-a');
test('timing-only template excludes identity, notes, location, funding, and runtime fields',()=>{
 const result=observe([shift(),shift({id:'cancelled',status:'Cancelled',start_time:undefined})]);
 assert.deepEqual(result,{entries:[{day_offset:0,start_time:'22:00',end_time:'06:00',break_minutes:30}],hours:8,skipped:1});
});
test('valid relative Sunday and absent break remain exact, not inferred',()=>{
 const result=observe([shift({date:'2027-01-03',break_minutes:undefined})]);
 assert.deepEqual(result.entries,[{day_offset:6,start_time:'22:00',end_time:'06:00'}]);
});
test('out-of-week, malformed, duplicate and foreign records reject the entire observation',()=>{
 for(const rows of [[shift({date:'2027-01-04'})],[shift({date:'2026-12-32'})],[shift({tenant_id:'tenant-b'})],[shift({id:undefined})],[shift(),shift()],[shift({status:'Unknown'})]])assert.throws(()=>observe(rows));
});
test('malformed times and invalid breaks do not become zero hours or valid reusable pattern',()=>{
 for(const changes of [{start_time:'25:00'},{end_time:'22:00'},{break_minutes:-1},{break_minutes:999},{break_minutes:'30'}])assert.throws(()=>observe([shift(changes)]));
});
test('active roster-pattern route uses complete epoch-bounded loads; no bulk/import/apply/delete mutation and no sensitive field projection',()=>{
 const source=readFileSync(new URL('../src/components/rostering/ShiftPatterns.jsx',import.meta.url),'utf8');
 assert.match(source,/key=\{scope\.key\}/);assert.match(source,/fetchAllRecords\(base44\.entities\.ShiftPatternTemplate/);
 assert.match(source,/fetchAllRecords\(base44\.entities\.Shift,[\s\S]*?'start_time', 'end_time', 'break_minutes'/);
 assert.match(source,/rosterPatternObservation\(shifts, from, scope\.tenant\)/);
 assert.match(source,/await checkActor\(TEMPLATE_WRITE_ROLES\)/);assert.match(source,/tenant_id: scope\.tenant/);
 assert.doesNotMatch(source,/\.bulkCreate\(|\.delete\(|employee_name|participant_name|staff_profile_id|participant_id|billable_rate/);
 assert.match(source,/Import patterns from intake/);assert.match(source,/Shared master · read-only/);
});
test('timing template UI verifies separate readback and holds mounted saves after uncertainty',()=>{
 const source=readFileSync(new URL('../src/components/rostering/ShiftPatterns.jsx',import.meta.url),'utf8');
 assert.match(source,/const receipt = await base44\.entities\.ShiftPatternTemplate\.create\(payload\)[\s\S]*const actual = await base44\.entities\.ShiftPatternTemplate\.get\(receipt.id\)/);
 assert.match(source,/actual\.pattern_json !== payload\.pattern_json/);
 assert.match(source,/writeHeld \|\| writeLock\.current/);
 assert.match(source,/setWriteHeld\(true\)/);
});
test('same-scope generation changes after creation or readback enter uncertain-write hold',()=>{
 const source=readFileSync(new URL('../src/components/rostering/ShiftPatterns.jsx',import.meta.url),'utf8');
 const attempted=source.slice(source.indexOf('const receipt = await base44.entities.ShiftPatternTemplate.create(payload)'),source.indexOf('setSaveOpen(false);',source.indexOf('const receipt = await base44.entities.ShiftPatternTemplate.create(payload)')));
 assert.equal([...attempted.matchAll(/if \(generation !== request.current\) throw/g)].length,2);
 assert.doesNotMatch(attempted,/generation !== request.current\) return/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readScopedRecord, confirmScopedCreate, confirmScopedUpdate, findLinkedRecord, createLinkedRecordOnce, emailSubmissionOutcome } from '../src/lib/shiftNoteReviewActions.js';
const scope={id:'actor-a',tenantId:'tenant-a',role:'Administration'};
const verifyScope=async()=>{};
const values={entry_kind:'Shift Note',person_type:'Participant',person_name:'Synthetic participant',body:'Synthetic note',entry_date:'2026-12-23',staff_involved:['Synthetic worker'],email_sent:false};
const createOptions=dao=>({dao,values,scope,verifyScope});
test('primary note independent get must confirm exact persisted tenant, identity and payload',async()=>{
  const saved={...values,id:'source-a',tenant_id:'tenant-a'};
  for(const invalid of [undefined,{...saved,tenant_id:'tenant-b'},{...saved,body:'different'},{...saved,staff_involved:['other']},{...saved,email_sent:true}]){
    let creates=0;
    await assert.rejects(()=>confirmScopedCreate(createOptions({create:async()=>{creates++;return {id:saved.id}},get:async()=>invalid})));
    assert.equal(creates,1);
  }
  let creates=0;
  await assert.rejects(()=>confirmScopedCreate(createOptions({create:async()=>{creates++;return {id:saved.id}}})));
  assert.equal(creates,0,'Unavailable readback means withhold write rather than guess');
  assert.deepEqual(await confirmScopedCreate(createOptions({create:async()=>({id:saved.id}),get:async()=>saved})),saved);
});
test('actor scope change before or after create prevents confirmation and related action eligibility',async()=>{
  let checks=0,creates=0;
  const dao={create:async()=>{creates++;return{id:'source-a'}},get:async()=>({...values,id:'source-a',tenant_id:scope.tenantId})};
  await assert.rejects(()=>confirmScopedCreate({dao,values,scope,verifyScope:async()=>{if(++checks===2)throw Error('account changed')}}));
  assert.equal(creates,1);
  await assert.rejects(()=>readScopedRecord(dao,'source-a',scope,async()=>{throw Error('scope changed')}));
});
test('marker update requires correct prior note and independent persisted update; false echo cannot confirm',async()=>{
  const original={...values,id:'source-a',tenant_id:'tenant-a'};
  let saved=original,updates=0;
  const dao={get:async()=>saved,update:async()=>{updates++;return {id:'source-a',email_sent:true}}};
  const input={dao,id:'source-a',before:{entry_kind:'Shift Note',body:values.body},values:{email_sent:true},scope,verifyScope};
  await assert.rejects(()=>confirmScopedUpdate(input));
  assert.equal(updates,1);
  saved={...original,body:'different'};
  await assert.rejects(()=>confirmScopedUpdate(input));
  assert.equal(updates,1,'No side effect when actual note differs');
  saved=original;
  dao.update=async()=>{updates++;saved={...saved,email_sent:true};return{id:'source-a'}};
  assert.equal((await confirmScopedUpdate(input)).email_sent,true);
  assert.equal(updates,2);
});
test('linked record existing is reused, malformed/incomplete/duplicate/foreign result prevents new downstream action',async()=>{
  const query={linked_entity_type:'CommunicationEntry',linked_entity_id:'source-a',title:'Review'};
  const record={...query,id:'task-a',tenant_id:scope.tenantId};
  let creates=0;
  const dao={filter:async()=>({items:[record],has_more:false}),get:async()=>record,create:async()=>{creates++;return{id:'task-a'}}};
  const input={dao,query,values:query,scope,verifyScope};
  assert.deepEqual(await createLinkedRecordOnce(input),{created:false,record});
  assert.equal(creates,0);
  for(const bad of [{items:[record],has_more:true,next_cursor:'next'},{items:[record,{...record,id:'task-b'}],has_more:false},{items:[{...record,tenant_id:'tenant-b'}],has_more:false},{items:[{...record,linked_entity_id:'other'}],has_more:false},{}]){
    dao.filter=async()=>bad;
    await assert.rejects(()=>createLinkedRecordOnce(input));
  }
  assert.equal(creates,0);
  dao.filter=async()=>({items:[],has_more:false});
  assert.equal(await findLinkedRecord(input),null);
  assert.deepEqual(await createLinkedRecordOnce(input),{created:true,record});
  assert.equal(creates,1);
});
test('aggregate email function reports only submission attempts, partial/malformed outcome cannot set full marker',()=>{
  const recipients=['synthetic-a@example.invalid','synthetic-b@example.invalid'];
  assert.equal(emailSubmissionOutcome({data:{ok:true,sent:2,failed:[]}},recipients),'all_reported');
  for(const response of [{data:{ok:true,sent:1,failed:[recipients[1]]}},{data:{ok:true,sent:2}},{data:{ok:false,sent:2,failed:[]}},{data:{ok:true,sent:'2',failed:[]}},{data:{error:'unknown'}},{}])assert.equal(emailSubmissionOutcome(response,recipients),'unknown_or_partial');
  assert.equal(emailSubmissionOutcome({data:{ok:true,sent:2,failed:[]}},[recipients[0],recipients[0]]),'unknown_or_partial');
});
test('source wiring preserves uncertain primary note, prevents repeat save and only advances downstream after readback',()=>{
  const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const shift=read('src/components/communications/ShiftNotes.jsx');
  const routing=read('src/lib/commRouting.js');
  assert.ok(shift.indexOf('await confirmScopedCreate({ dao: base44.entities.CommunicationEntry')<shift.indexOf('await routeDiaryEntry'));
  assert.match(shift,/savedRecord = record/);
  assert.match(shift,/setUncertainPrimary\(attemptedPrimary\)/);
  assert.match(shift,/!unlinkedActionsAllowed/);
  assert.match(shift,/provider delivery is not verified/);
  assert.doesNotMatch(shift,/Management email confirmed'/);
  assert.match(routing,/createLinkedRecordOnce/);
  assert.match(routing,/Prior feedback route needs manual reconciliation/);
  assert.match(routing,/Prior change-request route needs manual reconciliation/);
});

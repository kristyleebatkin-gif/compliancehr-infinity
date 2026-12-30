import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { readHandover, writeHandover, appendHandover } from '../src/components/teamleader/handoverNotes.js';
import { EMPLOYEE_ROSTER_CONTRACT, employeeRosterScope, invokeCanonicalEmployeeRoster } from '../src/lib/employeeRosterContract.js';
import { buildTenantMatrix, matrixCsv } from '../scripts/tenant-acceptance-matrix.mjs';

const read = p => readFileSync(new URL('../'+p, import.meta.url),'utf8');
const day='2026-12-23';
test('AT04-IE01: retired fixed-recipient incident workflow cannot trigger; successor has tenant and exact record context (static)',()=>{
  const retired=JSON.parse(read('base44/workflows/High Severity Incident Alert.jsonc'));
  assert.equal(retired.trigger.condition,'${ false }');
  assert.deepEqual(retired.definition.do, [{retired_no_action:{wait:'PT1S',then:'end','x-base44':{title:'Retired — no action',description:'No notification or record access'}}}]);
  assert.doesNotMatch(JSON.stringify(retired.definition), /send_email|incident_description|trigger.data|@/);
  const routed=JSON.parse(read('base44/workflows/Auto Route Incidents.jsonc'));
  assert.equal(routed.trigger.config.entity_name,'Incident');
  const args=routed.definition.do[0].route_entry.with.args;
  assert.equal(args.entity,'Incident');
  assert.equal(args.tenant_id,'${ .trigger.data.tenant_id // .trigger.old_data.tenant_id }');
  assert.equal(args.record_id,'${ .trigger.entity_id }');
});
test('AT04-HO01: handover drafts isolate account/tenant/date on one device; storage failure does not report save (DOM fixture)',()=>{
  const dom=new JSDOM('',{url:'https://example.test'});
  const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const previousEvent=Object.getOwnPropertyDescriptor(globalThis,'Event');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:dom.window.localStorage});
  Object.defineProperty(globalThis,'window',{configurable:true,value:dom.window});
  Object.defineProperty(globalThis,'Event',{configurable:true,value:dom.window.Event});
  try {
    assert.equal(writeHandover('a:u',day,'Synthetic draft'),true);
    assert.equal(readHandover('a:u',day),'Synthetic draft');
    for(const [scope,date] of [['b:u',day],['a:v',day],['a:u','2026-12-24'],['',day]]) assert.equal(readHandover(scope,date),'');
    assert.equal(appendHandover('a:u',day,'Calculator entry'),true);
    assert.equal(readHandover('a:u',day),'Synthetic draft\nCalculator entry');
    const storage=dom.window.localStorage;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.getItem(k),setItem(){throw new Error('quota');}}});
    assert.equal(writeHandover('a:u',day,'Unsaved draft'),false);
    assert.equal(readHandover('a:u',day),'Synthetic draft\nCalculator entry');
    assert.equal(writeHandover('',day,'No scope'),false);
  } finally {
    for(const [key,desc] of [['localStorage',previousStorage],['window',previousWindow],['Event',previousEvent]]) {
      if(desc) Object.defineProperty(globalThis,key,desc); else delete globalThis[key];
    }
    dom.window.close();
  }
  assert.match(read('src/components/teamleader/HandoverNotes.jsx'),/Device-only draft/);
});
const user={id:'worker-user',tenant_id:'tenant-a',personal_staff_profile_id:'worker-a',role:'Employee',account_status:'Active',access_approved:true};
const canonical={contract:EMPLOYEE_ROSTER_CONTRACT,scope:{tenant_id:'tenant-a',staff_profile_id:'worker-a'},items:[{id:'shift-a',action_permissions:['confirm']}],has_more:false};
test('AT22-R08: candidate roster client requires approved linked account and rejects stale identity or legacy response',async()=>{
  const calls=[];
  const sdk={functions:{invoke:async(name,payload)=>{calls.push({name,payload});return {data:canonical};}}};
  assert.equal(employeeRosterScope({...user,data:{tenant_id:'different'}}),null);
  await assert.rejects(()=>invokeCanonicalEmployeeRoster(sdk,{...user,access_approved:false},'list',{},()=>user));
  assert.equal(calls.length,0);
  const result=await invokeCanonicalEmployeeRoster(sdk,user,'list',{from:day,to:day,staff_profile_id:'forged'},()=>user);
  assert.deepEqual(result,canonical);
  assert.equal(calls[0].payload.staff_profile_id,undefined);
  assert.equal(calls[0].payload.tenant_id,'tenant-a');
  let current=user;
  const changed={functions:{invoke:async()=>{current={...user,id:'different'};return {data:canonical};}}};
  await assert.rejects(()=>invokeCanonicalEmployeeRoster(changed,user,'list',{},()=>current),/account changed/);
  const legacy={functions:{invoke:async()=>({data:{items:[]}})}};
  await assert.rejects(()=>invokeCanonicalEmployeeRoster(legacy,user,'list',{},()=>user),/Verified roster access/);
  const unrelated={functions:{invoke:async()=>({data:{...canonical,success:true,shift_id:'other',action:'start'}})}};
  await assert.rejects(()=>invokeCanonicalEmployeeRoster(unrelated,user,'start',{shift_id:'shift-a'},()=>user),/not confirmed/);
});
test('AT-TI01: entity matrix exactly covers schema inventory and never claims live acceptance',async()=>{
  const matrix=await buildTenantMatrix();
  const indexes=new Set(matrix.map(row=>row.entity));
  assert.equal(indexes.size,matrix.length);
  assert.ok(matrix.length>0);
  for(const row of matrix){
    assert.notEqual(row.group,'unclassified');
    assert.equal(row.live_status,'NOT RUN');
    assert.ok(row.allowed_case);assert.ok(row.denied_case);assert.ok(row.indirect_case);
    if(row.group==='business') assert.equal(row.tenant_field,'present');
  }
  assert.equal(matrixCsv(matrix).split('\n').filter(Boolean).length,matrix.length+1);
  assert.equal(read('docs/specifications/tenant-isolation-entity-matrix.csv'),matrixCsv(matrix));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCsv, fetchAllRecords } from '../src/lib/csvExport.js';
import {createClientTenantEpoch} from '../src/lib/clientTenantEpoch.js';
import {createClientScopedEntities} from '../src/lib/clientScopedEntities.js';
const cols = [{ key: 'value', label: 'Value' }];
test('CSV quotes comma, double quote, CR and LF', () => {
  assert.equal(buildCsv(cols, [{ value: 'a,b' }, { value: 'a"b' }, { value: 'a\rb' }, { value: 'a\nb' }]), 'Value\n"a,b"\n"a""b"\n"a\rb"\n"a\nb"');
});
test('CSV neutralises text formulas while preserving actual numbers', () => {
  for (const value of ['=1+1', '+SUM(1)', '-1+2', '@SUM(1)', '  =1', '\t=1', '\r=1']) {
    const cell = buildCsv(cols, [{ value }]).split('\n').slice(1).join('\n');
    assert(cell.startsWith("'") || cell.startsWith('"\''), JSON.stringify(value));
  }
  assert.equal(buildCsv(cols, [{ value: -5 }, { value: 'ordinary' }, { value: null }]), 'Value\n-5\nordinary\n');
  assert.equal(buildCsv([{ key: 'value', label: '=bad' }], []), "'=bad");
});
test('all-record export follows pages and forwards query options', async () => {
  const calls=[];const entity={filter:async(q,o)=>{calls.push([q,o]);return o.cursor?{items:[{id:'2'}],has_more:false,next_cursor:null}:{items:[{id:'1'}],has_more:true,next_cursor:'next'}}};
  assert.deepEqual(await fetchAllRecords(entity,{status:'Open'},'date',2),[{id:'1'},{id:'2'}]);
  assert.equal(calls[1][1].cursor,'next');assert.equal(calls[0][0].status,'Open');
});
test('all-record export refuses malformed pages', async () => {
  await assert.rejects(fetchAllRecords({filter:async()=>({items:null})}), /page/i);
});
test('all-record export refuses a repeating cursor rather than looping forever', async () => {
  let calls=0;
  await assert.rejects(fetchAllRecords({filter:async()=>{calls++;return {items:[],has_more:true,next_cursor:'same'}}}), /cursor/i);
  assert.equal(calls,2);
});

test('complete paging rejects missing or contradictory has_more and cursor instead of silently truncating',async()=>{
 for(const page of [{items:[]},{items:[],has_more:true},{items:[],has_more:false,next_cursor:'next'},
  {items:[{id:'a'},{id:'b'}],has_more:false},{items:[{id:null}],has_more:false}]){
  await assert.rejects(fetchAllRecords({filter:async()=>page},{},'date',1));
 }
});
test('duplicate stable IDs across or inside pages fail closed',async()=>{
 for(const duplicateAcross of [false,true]){
  const row={id:'same'};
  const entity={filter:async(q,o)=>duplicateAcross?(o.cursor?{items:[row],has_more:false}:{items:[row],has_more:true,next_cursor:'n'}):{items:[row,row],has_more:false}};
  await assert.rejects(fetchAllRecords(entity),/repeated record ID/i);
 }
});
test('a non-terminating sequence is bounded and never produces a partial complete export',async()=>{
 let n=0;
 await assert.rejects(fetchAllRecords({filter:async()=>({items:[],has_more:true,next_cursor:'next-'+(++n)})}),/safe pagination limit/i);
 assert.equal(n,200);
});
test('all pages are bound to the real browser adapter session including A to B to A',async()=>{
 const actor=(id,tenant)=>({id,tenant_id:tenant,role:'Provider Administrator',account_status:'Active',access_approved:true,email:id+'@example.invalid'});
 const state=createClientTenantEpoch();state.set(actor('a','ta'));
 const raw={Risk:{filter:async(q,o)=>({items:[{id:o.cursor?'b':'a',tenant_id:q.tenant_id}],has_more:!o.cursor,...(!o.cursor?{next_cursor:'n'}:{})})}};
 const entities=createClientScopedEntities(raw,state.snapshot,{knownTenantEntities:['Risk']});
 assert.equal((await fetchAllRecords(entities.Risk)).length,2);
 const original=entities.Risk;
 let calls=0;
 const shifting=new Proxy(original,{get(t,key){
  if(key==='filter')return async(...args)=>{
   calls++;const page=await t.filter(...args);
   state.set(actor('b','tb'));state.set(actor('a','ta'));
   return page;
  };
  return t[key];
 }});
 await assert.rejects(fetchAllRecords(shifting),/scope changed/i);
 assert.equal(calls,1);
});

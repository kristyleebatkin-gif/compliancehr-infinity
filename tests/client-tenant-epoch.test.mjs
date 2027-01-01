import test from 'node:test';
import assert from 'node:assert/strict';
import {createClientTenantEpoch} from '../src/lib/clientTenantEpoch.js';
import {createClientScopedEntities} from '../src/lib/clientScopedEntities.js';

const user=(id='actor-a',tenant='tenant-a',changes={})=>({id,tenant_id:tenant,role:'Provider Administrator',account_status:'Active',access_approved:true,email:id+'@example.invalid',...changes});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
function fixture(dao,actor=user()){
 const state=createClientTenantEpoch();state.set(actor);
 return {state,entities:createClientScopedEntities({Risk:{list:async()=>{throw Error('Unscoped list must not execute')},...dao}},state.snapshot,{knownTenantEntities:['Risk'],strictUntagged:true})};
}
test('epoch changes on actor, role, status, approval, email or tenant and same identity remains stable',()=>{
 const s=createClientTenantEpoch(),a=user();s.set(a);const epoch=s.snapshot().epoch;
 s.set({...a});assert.equal(s.snapshot().epoch,epoch);
 for(const b of [user('actor-b'),user('actor-a','tenant-b'),user('actor-a','tenant-a',{role:'Administration'}),user('actor-a','tenant-a',{access_approved:false}),user('actor-a','tenant-a',{account_status:'Suspended'}),user('actor-a','tenant-a',{email:'other@example.invalid'})]){
  const e=s.snapshot().epoch;s.set(b);assert.ok(s.snapshot().epoch>e);s.set(a);
 }
});
test('late auth response cannot undo logout or A to B to A epoch',()=>{
 const s=createClientTenantEpoch();s.set(user());const started=s.snapshot().epoch;s.set(null,{force:true});
 assert.throws(()=>s.acceptAuth(started,user()),/scope changed/);assert.equal(s.snapshot().user,null);
 s.set(user());const a=s.snapshot().epoch;s.set(user('actor-b','tenant-b'));s.set(user());
 assert.throws(()=>s.acceptAuth(a,user()),/scope changed/);
});
test('scalar calls are newly issued with exact captured tenant; no automatic retry or cached value',async()=>{
 const calls=[];const {entities}=fixture({count:async q=>{calls.push(q);return calls.length;}});
 assert.equal(await entities.Risk.count({status:'Open'}),1);assert.equal(await entities.Risk.count({status:'Open'}),2);
 assert.deepEqual(calls,[{status:'Open',tenant_id:'tenant-a'},{status:'Open',tenant_id:'tenant-a'}]);
 await assert.rejects(entities.Risk.count({tenant_id:'tenant-b'}));assert.equal(calls.length,2);
});
test('delayed response and failed throttled request cannot return or retry under a different epoch',async()=>{
 for(const fail of [false,true]){
  const d=deferred(),calls=[];const {state,entities}=fixture({count:async q=>{calls.push(q);return d.promise;}});
  const pending=entities.Risk.count({});state.set(user('actor-b','tenant-b'));state.set(user());
  if(fail)d.reject(Error('Rate limit exceeded Retry after 1s'));else d.resolve(4);
  await assert.rejects(pending);assert.equal(calls.length,1);
 }
});
test('business list uses tenant-filtered endpoint, projections include tenant and foreign or untagged rejected',async()=>{
 let rows=[{id:'x',tenant_id:'tenant-a',title:'a'}];const calls=[];
 const {entities}=fixture({filter:async(q,o)=>{calls.push([q,o]);return {items:rows,has_more:false};}});
 assert.equal((await entities.Risk.list({fields:['title'],limit:2})).items.length,1);
 assert.deepEqual(calls[0],[{tenant_id:'tenant-a'},{fields:['title','tenant_id'],limit:2}]);
 rows=[{id:'x',tenant_id:'tenant-b'}];await assert.rejects(entities.Risk.filter({}));
 rows=[{id:'x'}];await assert.rejects(entities.Risk.filter({}));
 rows=[{id:'x',tenant_id:'tenant-a',data:{tenant_id:'tenant-b'}}];await assert.rejects(entities.Risk.filter({}));
});
test('unknown tenant field cannot trigger unscoped fallback for reads or bulk query mutations',async()=>{
 for(const method of ['filter','count','aggregate','updateMany','deleteMany']){
  const calls=[],{entities}=fixture({[method]:async arg=>{calls.push(arg);throw Error('Unknown field tenant_id');}});
  await assert.rejects(method==='updateMany'?entities.Risk.updateMany({},{$set:{status:'Open'}}):entities.Risk[method]({}));
  assert.equal(calls.length,1);
  assert.equal((method==='aggregate'?calls[0].query:calls[0]).tenant_id,'tenant-a');
 }
});
test('missing or inactive business actor and malformed aggregate/count fail without data exposure',async()=>{
 let calls=0;const {state,entities}=fixture({count:async()=>{calls++;return '3';},aggregate:async()=>({})});
 await assert.rejects(entities.Risk.count({}));await assert.rejects(entities.Risk.aggregate({}));
 state.set(user('a','tenant-a',{access_approved:false}));await assert.rejects(entities.Risk.count({}));assert.equal(calls,1);
 state.set(null);await assert.rejects(entities.Risk.count({}));assert.equal(calls,1);
});
test('bulk update validates every stable row tenant before any write; scope change between get and write aborts',async()=>{
 const calls=[],{state,entities}=fixture({get:async id=>({id,tenant_id:id==='bad'?'tenant-b':'tenant-a'}),bulkUpdate:async payload=>{calls.push(payload);return {};},update:async()=>{calls.push('update');return {};}});
 await assert.rejects(entities.Risk.bulkUpdate([{id:'good'},{id:'bad'}]));assert.equal(calls.length,0);
 await entities.Risk.bulkUpdate([{id:'good',status:'Open'}]);assert.equal(calls.length,1);
 const d=deferred();const f=fixture({get:()=>d.promise,update:async()=>{calls.push('unexpected');}});
 const pending=f.entities.Risk.update('good',{status:'Closed'});f.state.set(user('actor-b','tenant-b'));d.resolve({id:'good',tenant_id:'tenant-a'});
 await assert.rejects(pending);assert.equal(calls.length,1);state.set(null);
});
test('distinct query remains explicitly tenant-filtered, cursor and arrays keep SDK shape',async()=>{
 const calls=[],{entities}=fixture({filter:async(q,o)=>{calls.push([q,o]);return o?.distinct?{items:['Class'],has_more:false}:[{id:'x',tenant_id:'tenant-a'}];}});
 assert.deepEqual((await entities.Risk.list({distinct:'hazard_class'})).items,['Class']);
 assert.deepEqual(await entities.Risk.filter({},{cursor:'abc',limit:2}),[{id:'x',tenant_id:'tenant-a'}]);
 assert.deepEqual(calls[1],[{tenant_id:'tenant-a'},{cursor:'abc',limit:2}]);
});

test('legacy positional list limits survive conversion to tenant-filtered options',async()=>{
 const calls=[],{entities}=fixture({filter:async(q,o)=>{calls.push([q,o]);return [];}});
 await entities.Risk.list('-created_date',50);
 assert.deepEqual(calls,[[{tenant_id:'tenant-a'},{sort:'-created_date',limit:50}]]);
});
test('distinct fails closed before malformed query or on object, ambiguous page or foreign row result',async()=>{
 let calls=0,result={items:['Class'],has_more:false};const {entities}=fixture({filter:async()=>{calls++;return result;}});
 for(const distinct of [true,{},'', 'tenant_id.foo'])await assert.rejects(entities.Risk.list({distinct}));
 assert.equal(calls,0);
 for(const bad of [{items:[{id:'foreign',tenant_id:'tenant-b'}],has_more:false},{items:['x']},{items:['x'],has_more:true}]){
  result=bad;await assert.rejects(entities.Risk.list({distinct:'hazard_class'}));
 }
});
test('bulk mutations reject identity paths and non-set operators before preflight or write',async()=>{
 let reads=0,writes=0;const {entities}=fixture({get:async id=>{reads++;return {id,tenant_id:'tenant-a'};},bulkUpdate:async()=>{writes++;},updateMany:async()=>{writes++;}});
 for(const changes of [{tenant_id:'tenant-a'},{'data.tenant_id':'tenant-b'},{data:{tenant_id:'tenant-b'}},{details:{organisation_id:'tenant-b'}}]){
  await assert.rejects(entities.Risk.bulkUpdate([{id:'a',...changes}]));
  await assert.rejects(entities.Risk.updateMany({},{$set:changes}));
 }
 await assert.rejects(entities.Risk.updateMany({},{$rename:{status:'tenant_id'}}));
 assert.equal(reads,0);assert.equal(writes,0);
 await entities.Risk.bulkUpdate([{id:'a',status:'Open'}]);
 await entities.Risk.updateMany({},{$set:{status:'Closed'}});
 assert.equal(reads,1);assert.equal(writes,2);
});

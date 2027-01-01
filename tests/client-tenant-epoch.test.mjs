import test from 'node:test';
import assert from 'node:assert/strict';
import {createClientTenantEpoch} from '../src/lib/clientTenantEpoch.js';
import {createClientScopedEntities,approvedClientScope,sameClientScope,checkedScopedRows,exactNotification} from '../src/lib/clientScopedEntities.js';
import {readFileSync} from 'node:fs';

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


function realtime(entity='Risk',actor=user(),known=[entity]){
 const state=createClientTenantEpoch();state.set(actor);
 let listen,subscribed=0,disposed=0;
 const raw={[entity]:{subscribe(cb){subscribed++;listen=cb;return ()=>disposed++;}}};
 const entities=createClientScopedEntities(raw,state.snapshot,{knownTenantEntities:known});
 return {state,entities,send:event=>listen?.(event),counts:()=>[subscribed,disposed]};
}
const event=(changes={},type='update')=>({type,id:'row-a',data:{id:'row-a',tenant_id:'tenant-a',...changes},timestamp:'ignored'});
test('business realtime callback is a synchronous disposer and receives only a sanitized refresh signal',()=>{
 const f=realtime(),seen=[];
 const stop=f.entities.Risk.subscribe(signal=>seen.push(signal));
 assert.equal(typeof stop,'function');
 f.send(event({title:'synthetic secret'},'create'));f.send(event({},'update'));f.send(event({},'delete'));
 assert.deepEqual(seen,[{type:'create'},{type:'update'},{type:'delete'}]);assert.ok(Object.isFrozen(seen[0]));
 stop();stop();f.send(event());assert.deepEqual(f.counts(),[1,1]);assert.equal(seen.length,3);
});
test('foreign, untagged, conflicting, oversize, malformed and mismatched realtime records provide no callback',()=>{
 const f=realtime(),seen=[];f.entities.Risk.subscribe(e=>seen.push(e));
 for(const bad of [null,{},event({tenant_id:'tenant-b'}),event({tenant_id:undefined}),
  event({data:{tenant_id:'tenant-b'}}),event({data:{tenant_id:''}}),event({data:{tenant_id:false}}),event({_oversize:true}),event({id:'different'}),
  event({},'unknown'),{type:'delete',id:'row-a'}, {...event(),id:''}, {...event(),data:[]}])f.send(bad);
 assert.equal(seen.length,0);f.send(event());assert.equal(seen.length,1);
});
test('notification realtime additionally requires exact recipient including conflicting nested recipient',()=>{
 const f=realtime('Notification'),seen=[];f.entities.Notification.subscribe(e=>seen.push(e));
 for(const row of [{},{recipient_id:'actor-b'},{recipient_id:'actor-a',data:{recipient_id:'actor-b'}},{recipient_id:'actor-a',data:{recipient_id:''}},{recipient_id:'actor-a',data:{recipient_id:false}},{recipient_id:'actor-a',tenant_id:'tenant-b'}])f.send(event(row));
 assert.equal(seen.length,0);f.send(event({recipient_id:'actor-a',message:'synthetic payload'}));
 assert.deepEqual(seen,[{type:'update'}]);
});
test('realtime subscriptions cannot deliver after logout, account switch or A-B-A',()=>{
 for(const next of [null,user('actor-b'),user('actor-a','tenant-b'),user('actor-a','tenant-a',{role:'Administration'}),user('actor-a','tenant-a',{access_approved:false}),user('actor-a','tenant-a',{account_status:'Suspended'})]){
  const f=realtime(),seen=[];const stop=f.entities.Risk.subscribe(e=>seen.push(e));
  f.state.set(next);f.send(event());f.state.set(user());f.send(event());
  assert.equal(seen.length,0);stop();assert.deepEqual(f.counts(),[1,1]);
 }
});
test('inactive, conflicting, missing or unclassified realtime subscription never calls native subscribe',()=>{
 for(const actor of [null,user('actor-a','tenant-a',{access_approved:false}),user('actor-a','tenant-a',{account_status:'Suspended'}),user('actor-a','tenant-a',{data:{tenant_id:'tenant-b'}})]){
  const f=realtime('Risk',actor),stop=f.entities.Risk.subscribe(()=>assert.fail());assert.equal(typeof stop,'function');stop();assert.deepEqual(f.counts(),[0,0]);
 }
 for(const entity of ['UnknownRecord','User','Tenant']){
  const f=realtime(entity,user(),entity==='UnknownRecord'?[]:[entity]);f.entities[entity].subscribe(()=>assert.fail())();assert.deepEqual(f.counts(),[0,0]);
 }
});
test('UI actor scope must match entire current context and is invalid after A-B-A',()=>{
 const state=createClientTenantEpoch();state.set(user());
 const scope=approvedClientScope(state.snapshot(),user());
 assert.ok(scope);assert.equal(scope.actor,'actor-a');assert.equal(scope.tenant,'tenant-a');
 for(const actor of [null,user('actor-b'),user('actor-a','tenant-b'),user('actor-a','tenant-a',{role:'Administration'}),user('actor-a','tenant-a',{email:'other@example.invalid'})])assert.equal(approvedClientScope(state.snapshot(),actor),null);
 state.set(user('actor-b'));state.set(user());assert.equal(sameClientScope(scope,state.snapshot()),false);
});
test('checked notification page rejects bad identity, duplicate IDs, limit, unknown cursor and wrong recipient',()=>{
 const state=createClientTenantEpoch();state.set(user());
 const scope=approvedClientScope(state.snapshot()),good={id:'n1',tenant_id:'tenant-a',recipient_id:'actor-a',read:false};
 const check=page=>checkedScopedRows(page,scope,2,n=>exactNotification(n,scope));
 assert.deepEqual(check({items:[good],has_more:false}),[good]);assert.deepEqual(check([]),[]);
 for(const bad of [null,[good,good],[{...good,id:''}],[{...good,tenant_id:'tenant-b'}],[{...good,recipient_id:'actor-b'}],[{...good,data:{recipient_id:'actor-b'}}],[good,{...good,id:'n2'},{...good,id:'n3'}],{items:[good],has_more:true}])assert.throws(()=>check(bad));
});
test('active realtime consumers refresh checked records instead of inserting event payload; unread cache is epoch keyed',()=>{
 const src=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 const layout=src('../src/components/AppLayout.jsx'),banter=src('../src/components/communications/TeamBanter.jsx'),notifications=src('../src/pages/Notifications.jsx'),counts=src('../src/lib/usePersonalReminders.js');
 assert.doesNotMatch(layout,/Notification\.(filter|subscribe|updateMany)/);
 for(const source of [banter,notifications]){
  assert.match(source,/key=\{scope\.key\}/);assert.match(source,/sameClientScope\(scope,getClientTenantContext\(\)\)/);
  assert.match(source,/checkedScopedRows\(/);assert.doesNotMatch(source,/event\.data/);
 }
 assert.match(banter,/auth\.me\(\)/);assert.match(banter,/CommunicationEntry\.get\(receipt\.id\)/);assert.match(banter,/setUncertain\(true\)/);
 assert.match(notifications,/auth\.me\(\)/);assert.match(notifications,/Notification\.get\(notification\.id\)/);assert.match(notifications,/exactNotification\(receipt,scope\)/);
 assert.match(counts,/\['notification-unread-count',scope\?\.tenant,scope\?\.actor,scope\?\.key\]/);
});

test('explicitly malformed nested tenant or recipient metadata is refused even with a matching top-level identity',()=>{
 const state=createClientTenantEpoch();state.set(user());
 const scope=approvedClientScope(state.snapshot()),good={id:'n',tenant_id:'tenant-a',recipient_id:'actor-a'};
 for(const bad of ['',false,0,{},[]]){
  assert.equal(exactNotification({...good,data:{recipient_id:bad}},scope),false);
  assert.equal(exactNotification({...good,data:{tenant_id:bad}},scope),false);
  assert.throws(()=>checkedScopedRows([{...good,data:{tenant_id:bad}}],scope,1));
 }
 assert.ok(exactNotification({...good,data:{recipient_id:null}},scope));
});

test('unreviewed natural-key upsert, import and unknown methods cannot reach raw business, shared or system SDK',async()=>{
 for(const entity of ['Risk','NdisUpdate','User','UnknownRecord']){
  let calls=0;
  const state=createClientTenantEpoch();state.set(user());
  const dao=Object.fromEntries(['upsert','importEntities','newMethod'].map(m=>[m,async()=>{calls++;}]));
  const entities=createClientScopedEntities({[entity]:dao},state.snapshot,{knownTenantEntities:['Risk']});
  for(const method of ['upsert','importEntities','newMethod'])await assert.rejects(entities[entity][method]({}),/unavailable/);
  assert.equal(calls,0);
 }
});

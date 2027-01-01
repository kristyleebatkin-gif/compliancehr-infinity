import test from 'node:test';
import assert from 'node:assert/strict';
import {createClientTenantEpoch} from '../src/lib/clientTenantEpoch.js';
import {createClientScopedEntities} from '../src/lib/clientScopedEntities.js';
import {fetchAllRecords} from '../src/lib/csvExport.js';
const actor=(id='a',tenant='ta',role='Provider Administrator',extra={})=>({id,tenant_id:tenant,role,account_status:'Active',access_approved:true,email:id+'@example.invalid',...extra});
function setup(name,dao,user=actor()){
 const state=createClientTenantEpoch();state.set(user);return {state,entity:createClientScopedEntities({[name]:dao},state.snapshot,{knownTenantEntities:[],strictUntagged:true})[name]};
}
const page=items=>({items,has_more:false,next_cursor:null});
test('classified untagged shared library rows survive full cursor read without a tenant filter',async()=>{
 const calls=[];const {entity}=setup('NdisUpdate',{filter:async(q,o)=>{calls.push([q,o]);return page([{id:'news',title:'Stored synthetic news'}]);}});
 assert.equal((await fetchAllRecords(entity,{},'id')).length,1);
 assert.deepEqual(calls[0][0],{});assert.equal(calls[0][1].limit,500);
});
test('library rows with any tenant metadata are not silently accepted or omitted',async()=>{
 for(const row of [{id:'x',tenant_id:'ta'},{id:'x',tenant_id:'shared'},{id:'x',tenant_id:''},{id:'x',data:{tenant_id:'other'}},{id:'x',tenant_id:false}]){
  const {entity}=setup('NdisUpdate',{filter:async()=>page([row])});
  await assert.rejects(entity.filter({}));
 }
});
test('shared templates allow exact own copies and shared masters with explicit allowed scope and preserved count/options',async()=>{
 const calls=[];const rows=[{id:'local',tenant_id:'ta'},{id:'master',tenant_id:'shared'}];
 const {entity}=setup('TrainingModule',{list:async()=>{throw Error('Unscoped list must not execute');},filter:async(...args)=>{calls.push(args);return typeof args[1]==='object'?page(rows):rows;},count:async q=>{calls.push([q]);return 2;},aggregate:async p=>{calls.push([p]);return {rows:[]};},get:async id=>rows.find(x=>x.id===id)});
 assert.deepEqual((await entity.list({limit:2,fields:['title']})).items,rows);
 assert.deepEqual(calls[0],[{tenant_id:{$in:['ta','shared']}},{limit:2,fields:['title','id','tenant_id']}]);
 assert.deepEqual(await entity.filter({status:'Active'},'-created_date',2,3,['title']),rows);
 assert.deepEqual(calls[1],[{$and:[{status:'Active'},{tenant_id:{$in:['ta','shared']}}]},'-created_date',2,3,['title','id','tenant_id']]);
 assert.equal(await entity.count({status:'Active'}),2);
 assert.deepEqual(calls[2],[{$and:[{status:'Active'},{tenant_id:{$in:['ta','shared']}}]}]);
 await entity.aggregate({groupBy:'status'});assert.deepEqual(calls[3][0].query,{tenant_id:{$in:['ta','shared']}});
 assert.equal((await entity.get('master')).id,'master');
});
test('shared template foreign, untagged, conflicting or duplicate rows fail entire read; explicit owner query remains exact',async()=>{
 const good={id:'own',tenant_id:'ta'},master={id:'shared-id',tenant_id:'shared'};
 for(const rows of [[good,{id:'b',tenant_id:'other'}],[{id:'missing'}],[{id:'conflict',tenant_id:'ta',data:{tenant_id:'shared'}}],[good,good]]){
  const {entity}=setup('TrainingModule',{filter:async()=>page(rows)});await assert.rejects(entity.filter({}));
 }
 const {entity}=setup('TrainingModule',{filter:async()=>page([master])});
 await assert.rejects(entity.filter({tenant_id:'ta'}));
});
test('shared reads require approved actor and reject stale A-B-A responses',async()=>{
 let calls=0;for(const user of [null,actor('a','ta','Provider Administrator',{access_approved:false}),actor('a','shared')]){
  const {entity}=setup('NdisUpdate',{filter:async()=>{calls++;return page([]);}},user);
  await assert.rejects(entity.filter({}));
 }assert.equal(calls,0);
 let release;const pending=new Promise(r=>release=r);const {entity,state}=setup('TrainingModule',{filter:()=>pending});
 const promise=entity.filter({});state.set(actor('b','tb'));state.set(actor());release(page([{id:'m',tenant_id:'shared'}]));
 await assert.rejects(promise,/scope changed/);
});
test('shared library writes are owner-only, untagged, exact preflight; bulk writes never call raw',async()=>{
 let writes=0;const raw={create:async payload=>{writes++;assert.equal('tenant_id' in payload,false);return {id:'n',...payload};},get:async id=>({id}),update:async(id,p)=>{writes++;return {id,...p};},delete:async()=>{writes++;return {success:true};},bulkCreate:async()=>writes++,updateMany:async()=>writes++,bulkUpdate:async()=>writes++,deleteMany:async()=>writes++};
 const regular=setup('NdisUpdate',raw).entity;
 await assert.rejects(regular.create({title:'x'}));assert.equal(writes,0);
 const owner=setup('NdisUpdate',raw,actor('a','ta','admin')).entity;
 await owner.create({title:'x'});await owner.update('n',{title:'y'});await owner.delete('n');assert.equal(writes,3);
 await assert.rejects(owner.create({tenant_id:'ta'}));
 for(const m of ['bulkCreate','updateMany','bulkUpdate','deleteMany'])await assert.rejects(owner[m]({}));
 assert.equal(writes,3);
});
test('shared copies preserve nested content IDs but hold master, foreign and bulk writes',async()=>{
 const calls=[];const raw={get:async id=>({id,tenant_id:id==='master'?'shared':id==='foreign'?'other':'ta'}),create:async payload=>{calls.push(payload);return {id:'new',...payload};},update:async(id,p)=>{calls.push(p);return {id,...p};},delete:async()=>{calls.push('delete');return {success:true};},bulkCreate:async()=>calls.push('bulk'),updateMany:async()=>calls.push('bulk')};
 const {entity}=setup('FormTemplate',raw);
 await entity.create({title:'synthetic',fields:[{id:'field-1',label:'Example'}]});
 assert.equal(calls[0].tenant_id,'ta');assert.equal(calls[0].fields[0].id,'field-1');
 await entity.update('own',{title:'new'});
 for(const id of ['master','foreign']){
  await assert.rejects(entity.update(id,{title:'bad'}));await assert.rejects(entity.delete(id));
 }
 await assert.rejects(entity.create({tenant_id:'shared'}));await assert.rejects(entity.create({fields:[{tenant_id:'other'}]}));
 await assert.rejects(entity.bulkCreate([]));await assert.rejects(entity.updateMany({},{$set:{title:'bad'}}));
 assert.equal(calls.length,2);
});
test('projection is transmitted with id and tenant preserved by shared copy adapter',async()=>{
 const calls=[];const {entity}=setup('TrainingModule',{filter:async(q,o)=>{calls.push(o);return page([{id:'m',tenant_id:'shared',title:'Synthetic'}]);}});
 await fetchAllRecords(entity,{status:'Active'},'id',5,['title']);
 assert.deepEqual(calls[0].fields,['title','id','tenant_id']);
});

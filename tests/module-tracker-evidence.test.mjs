import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { trackerActor,trackerDate,countEvidence,moduleRoute,scopedNotificationPage } from '../src/lib/moduleTrackerEvidence.js';
const actor={id:'worker-a',tenant_id:'business-a',role:'Employee',account_status:'Active',access_approved:true};
const scope=trackerActor(actor);
const notification=(id,values={})=>({id,tenant_id:scope.tenant,recipient_id:scope.userId,read:false,action_url:'/tasks',...values});

test('only active approved unambiguous business identities produce tracker scope',()=>{
  assert.deepEqual(scope,{tenant:'business-a',userId:'worker-a',role:'Employee',organisation:null});
  for(const u of [null,{...actor,account_status:'Suspended'},{...actor,access_approved:false},{...actor,tenant_id:null},{...actor,id:''},{...actor,data:{tenant_id:'foreign'}}])assert.equal(trackerActor(u),null);
});
test('Brisbane day boundary and date windows are independent of host UTC date',()=>{
  assert.equal(trackerDate(Date.parse('2026-12-21T13:59:59.999Z')),'2026-12-21');
  assert.equal(trackerDate(Date.parse('2026-12-21T14:00:00.000Z')),'2026-12-22');
  assert.equal(trackerDate(Date.parse('2026-12-31T14:00:00.000Z'),1),'2027-01-02');
  assert.throws(()=>trackerDate(NaN)); assert.throws(()=>trackerDate(Date.now(),1.2));
});
test('verified zero is distinct from failed, invalid and malformed tracker counts',()=>{
  assert.equal(countEvidence({status:'fulfilled',value:0}),0);
  assert.equal(countEvidence({status:'fulfilled',value:{count:2}}),2);
  for(const value of [null,undefined,'0',-1,NaN,Infinity,.5,{count:'4'},{}])assert.equal(countEvidence({status:'fulfilled',value}),null);
  assert.equal(countEvidence({status:'rejected',reason:'outage'}),null);
});
test('notification route uses exact local first segment and supported aliases',()=>{
  assert.equal(moduleRoute('/rostering?q=1'),'/roster');
  assert.equal(moduleRoute('/tasks/123#detail'),'/tasks');
  assert.equal(moduleRoute('/tasks-extra'),'/tasks-extra');
  for(const route of ['https://example.test/tasks','//example.test/tasks','/tasks/../hr','/tasks%2Fhr','/tasks bad','\\tasks'])assert.equal(moduleRoute(route),null);
});
test('notification read model refuses cross-tenant, cross-person, duplicate or malformed records',()=>{
  for(const rows of [[notification('x',{tenant_id:'foreign'})],[notification('x',{recipient_id:'foreign'})],[notification('x',{organisation_id:'foreign'})],[notification('x',{read:true})],[notification('x'),notification('x')],[{}]])assert.throws(()=>scopedNotificationPage({items:rows},scope,'/tasks'));
  assert.throws(()=>scopedNotificationPage({},scope,'/tasks'));
  const orgScope=trackerActor({...actor,organisation_id:'org-a'});
  assert.equal(scopedNotificationPage({items:[notification('n',{organisation_id:'org-a'})]},orgScope,'/tasks').items.length,1);
  assert.throws(()=>scopedNotificationPage({items:[notification('n',{organisation_id:'business-a'})]},orgScope,'/tasks'));
});
test('notification sample filters exact routes and preserves incompleteness even without cursor',()=>{
  const rows=[notification('x'),notification('y',{action_url:'/tasks-extra'}),notification('z',{action_url:'/hr?link=/tasks'})];
  assert.deepEqual(scopedNotificationPage({items:rows,has_more:true},scope,'/tasks'),{items:[rows[0]],partial:true});
  assert.equal(scopedNotificationPage(rows,scope,'/tasks',3).partial,true);
  assert.deepEqual(scopedNotificationPage({items:[]},scope,'/tasks'),{items:[],partial:false});
});
test('shared tracker and bell use verified scoped query keys, no unscoped reads or all-clear copy',async()=>{
  const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
  const tracker=await read('src/lib/moduleTrackers.js');
  const hook=await read('src/lib/useModuleTrackerCounts.js');
  const bell=await read('src/components/ModuleAlertsButton.jsx');
  const strip=await read('src/components/ModuleComplianceStrip.jsx');
  assert.match(hook,/scope\?\.tenant,scope\?\.userId,scope\?\.role,path,day/);
  assert.match(hook,/isAuthenticated \? trackerActor/);
  assert.match(hook,/MODULE_DIRECTORY\.some/);
  assert.match(hook,/loadTrackerCounts\(path,\{scope,now\}\)/);
  assert.match(hook,/refetchOnWindowFocus:true/);
  assert.match(bell,/const incomplete=unavailable\|\|partial\|\|pending\|\|stale/);
  assert.match(tracker,/tenant_id: scope\.tenant/);
  assert.doesNotMatch(tracker,/countsCache|MODULE_TRACKERS\['\/rostering'\] = MODULE_TRACKERS\['\/roster'\]/);
  assert.match(bell,/tenant_id:scope\.tenant,recipient_id:scope\.userId,read:false/);
  assert.match(bell,/const day = trackerDate\(now\)/);
  assert.equal((bell.match(/Date\.now\(\)/g)||[]).length,1);
  assert.match(bell,/scopedNotificationPage\(page,scope,seg\)/);
  assert.doesNotMatch(bell,/everything is in date|\.includes\(seg\)/);
  assert.match(strip,/Module tracker not configured/);
  assert.match(strip,/Some source counts unavailable/);
});

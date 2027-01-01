import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyEnterpriseTelemetry,intelligenceScope,readEnterpriseTelemetry,observedCount} from '../src/lib/enterpriseIntelligenceTruth.js';

const user={id:'admin-a',tenant_id:'tenant-a',role:'admin',account_status:'Active',access_approved:true,email:'admin@example.invalid'};
function fixture({auth=()=>user,values={},onCount}={}){
 const calls=[];
 const entities=new Proxy({}, {get:(_,entity)=>({count:async query=>{calls.push([entity,query]);onCount?.();if(values[entity] instanceof Error)throw values[entity];return Object.hasOwn(values,entity)?values[entity]:3;}})});
 return {client:{auth:{me:async()=>auth()},entities},calls};
}
test('unmeasured starts null; count zero distinct from unavailable and no fabricated scores',()=>{
 for(const x of Object.values(emptyEnterpriseTelemetry()))assert.equal(x,null);
 assert.equal(observedCount(0),'0');for(const x of [null,undefined,-1,1.5,NaN,'0',{}])assert.equal(observedCount(x),'Not measured');
});
test('exact tenant scoped count reads only; goal and consent evidence not inferred',async()=>{
 const scope=intelligenceScope(user),f=fixture({values:{Risk:0,Incident:new Error('denied'),Shift:'invalid'}});
 const result=await readEnterpriseTelemetry(f.client,scope,()=>scope);
 assert.equal(result.risks,0);assert.equal(result.incidents,null);assert.equal(result.serviceDelivery,null);
 assert.equal(result.goals,null);assert.equal(result.consents,null);assert.equal(f.calls.some(([e])=>e==='Goal'||e.includes('Consent')),false);
 assert.ok(f.calls.length>0);for(const [,query] of f.calls)assert.deepEqual(query,{tenant_id:'tenant-a'});
});
test('inactive, unsupported, conflict and invalid actor denied before any read',async()=>{
 for(const u of [{...user,role:'Employee'},{...user,role:'Participant'},{...user,access_approved:false},{...user,account_status:'Disabled'},{...user,data:{tenant_id:'other'}},{...user,email:'invalid'}]){
  const scope=intelligenceScope(u),f=fixture({auth:()=>u});assert.equal(scope,null);assert.deepEqual(await readEnterpriseTelemetry(f.client,scope,()=>scope),emptyEnterpriseTelemetry());assert.equal(f.calls.length,0);
 }
});
test('scope changed during count suppresses all obtained values',async()=>{
 const scope=intelligenceScope(user);let current=scope;
 const f=fixture({onCount:()=>{current=null}});assert.deepEqual(await readEnterpriseTelemetry(f.client,scope,()=>current),emptyEnterpriseTelemetry());
 let actor=user;const g=fixture({auth:()=>actor,onCount:()=>{actor={...user,access_approved:false}}});assert.deepEqual(await readEnterpriseTelemetry(g.client,scope,()=>scope),emptyEnterpriseTelemetry());
});
test('dashboard and scripted copilot cannot create fake results, audit exports, automation or CAPA',()=>{
 const read=p=>readFileSync(new URL('../src/components/compliance/'+p+'.jsx',import.meta.url),'utf8');
 const dashboard=read('EnterpriseToolsAiIntelligencePlatform'),copilot=read('EnterpriseAiCopilotSuite');
 for(const source of [dashboard,copilot]){
  assert.doesNotMatch(source,/Math\.max\(8[0-9]|\.create\(|\.bulkCreate\(|\.invoke\(|downloadCsv|\.filter\(\{\}|Permission, Privacy & Consent Gate Verified|Auto-Create Action Plan &amp; CAPA/);
 }
 assert.match(dashboard,/No compliance percentage or readiness status is measured here/);
 assert.match(dashboard,/Counts are SDK-reported records/);assert.match(dashboard,/Bulk execution is paused/);
 assert.match(copilot,/Workspace navigation only/);assert.match(copilot,/No compliance or human-review claim/);
 assert.match(dashboard,/generation\.current/);assert.match(dashboard,/snapshot\?\.key===scopeKey/);
});
test('Administration permitted roster uses canonical rostering navigation grant',async()=>{
 const admin={...user,role:'Administration'},scope=intelligenceScope(admin),f=fixture({auth:()=>admin});
 const r=await readEnterpriseTelemetry(f.client,scope,()=>scope);
 assert.equal(r.serviceDelivery,3);assert.ok(f.calls.some(([entity,query])=>entity==='Shift'&&query.tenant_id===scope.tenantId));
});

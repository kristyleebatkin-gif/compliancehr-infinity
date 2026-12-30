import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {proposedBusinessBoundary,syntheticAccessBoundary,candidateJobTarget,buildBoundaryInventory} from '../scripts/option-a-release-plan.mjs';
import {BUSINESS_OWNED_ENTITIES} from '../src/lib/tenantClassification.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('candidate four-operation outer boundary covers every business schema and preserves existing rules',()=>{
 const schemas=readdirSync(new URL('../base44/entities/',import.meta.url)).filter(x=>x.endsWith('.jsonc')).map(f=>JSON.parse(read('base44/entities/'+f)));
 const plans=schemas.map(proposedBusinessBoundary).filter(Boolean);
 assert.equal(plans.length,BUSINESS_OWNED_ENTITIES.length);
 for(const p of plans){
  const schema=schemas.find(s=>s.name===p.entity);
  assert.equal(p.releaseStatus,'NOT APPLIED');
  for(const op of ['read','create','update','delete']){
   const rule=p.rls[op];
   if(schema.rls?.[op]===false){assert.equal(rule,false);continue;}
   const json=JSON.stringify(rule);
   assert.match(json,/platform_access_scope/);assert.match(json,/__metadata_owner__/);assert.match(json,/account_status/);assert.match(json,/access_approved/);
   if(schema.rls?.[op]&&Object.keys(schema.rls[op]).length)assert.deepEqual(rule.$and[0],schema.rls[op]);
  }
 }
});
test('two synthetic tenants: metadata owner, old admin, missing tags, stale/forged scopes and revoked identities do not pass the candidate boundary',()=>{
 const a={scope:'tenant',nativeRole:'user',tenant:'org-a',active:true,approved:true};
 const b={...a,tenant:'org-b'};
 assert.equal(syntheticAccessBoundary(a,{tenant_id:'org-a'}),true);
 assert.equal(syntheticAccessBoundary(b,{tenant_id:'org-b'}),true);
 for(const p of [a,b])for(const t of [null,'','shared','__metadata_owner__',p.tenant==='org-a'?'org-b':'org-a'])assert.equal(syntheticAccessBoundary(p,{tenant_id:t}),false);
 for(const p of [{...a,scope:'metadata_owner'},{...a,nativeRole:'admin'},{...a,active:false},{...a,approved:false},{...a,scope:null},{...a,tenant:null}])assert.equal(syntheticAccessBoundary(p,{tenant_id:'org-a'}),false);
});
test('tenant job plan denies browser/admin fanout, arbitrary target, stale binding and unverified retry evidence',()=>{
 const good={origin:'verified-server-job',tenant:'org-a',active:true,idempotencyVerified:true};
 assert.equal(candidateJobTarget(good,'org-a'),true);assert.equal(candidateJobTarget(good,'org-b'),false);
 for(const p of [{...good,origin:'browser'},{...good,origin:'admin'},{...good,idempotencyVerified:false},{...good,active:false}])assert.equal(candidateJobTarget(p,'org-a'),false);
});
test('inventory covers source functions, scheduled/record workflows and all entities; every runtime check open',async()=>{
 const inv=await buildBoundaryInventory();
 assert.equal(inv.entities.length,244);assert.ok(inv.functions.length>100);assert.equal(inv.workflows.length,readdirSync(new URL('../base44/workflows/',import.meta.url)).filter(x=>x.endsWith('.jsonc')).length);
 const governanceHook=inv.workflows.find(w=>w.name==='Protect AI Governance Tenant');
 assert.deepEqual(governanceHook,{name:'Protect AI Governance Tenant',trigger:'hook',hookType:'entity_before_write',functionTargets:[],tenantJobBinding:'NOT VERIFIED',status:'OPEN'});
 assert.ok(inv.functions.every(f=>f.nativeTest==='NOT RUN'));assert.ok(inv.entities.every(e=>e.nativeTest==='NOT RUN'));assert.ok(inv.workflows.every(w=>w.tenantJobBinding==='NOT VERIFIED'));
 const config=JSON.parse(read('base44/mcp/config.json')).tools.entity_overrides;
 for(const entity of inv.entities){
  const ops=config[entity.entity]?.operations;
  if(Array.isArray(ops)&&ops.length===0)assert.equal(entity.mcpRead,'explicit empty operations: runtime not verified');
  if(Array.isArray(ops)&&ops.includes('read'))assert.equal(entity.mcpRead,'explicit read');
  assert.equal(entity.nativeTest,'NOT RUN');
 }
 assert.deepEqual(JSON.parse(read('docs/specifications/option-a-boundary-inventory.json')),inv);
});
test('slim header critical color endpoint contrast meets source target; not device/gradient conformance',()=>{
 const css=read('src/components/slimHeader.css');assert.doesNotMatch(css,/#0072FF/);assert.doesNotMatch(css,/brightness\(1\.12\)/);
 const lum=hex=>{const rgb=hex.match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
 for(const c of ['0064E0','5A00D6','D9006C','C4146B','0A2B6D']) assert.ok(1.05/(lum(c)+.05)>=4.5,c);
 assert.ok((lum('F4F9FF')+.05)/(lum('668BB9')+.05)>=3);
});

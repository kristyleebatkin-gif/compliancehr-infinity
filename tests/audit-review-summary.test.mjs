import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditSummaryScope, auditScopeMatches, collectAuditReviewSummary } from '../src/lib/auditReviewSummary.js';
const actor = { id:'user-a', tenant_id:'tenant-a', account_status:'Active', access_approved:true, role:'Compliance Manager' };
const scope = auditSummaryScope(actor);
function fakeEntities({ count=1, rows=()=>({items:[{id:'row-1',tenant_id:'tenant-a'}],has_more:false}), fail=false }={}) {
  const calls=[];
  return { calls, entities:new Proxy({}, {get(_,entity) {
    return {count:async query=>{calls.push({entity,query});if(fail) throw new Error('read denied');return count;},
      filter:async (query,options)=>{calls.push({entity,query,options}); return rows(options);}};
  }}) };
}
test('internal review requires active approved role and stable tenant identity',()=>{
  assert.deepEqual(scope,{id:'user-a',tenantId:'tenant-a',role:'Compliance Manager'});
  for(const changed of [{role:'Auditor'},{role:'Support Worker'},{access_approved:false},{account_status:'Suspended'},{tenant_id:null},{data:{tenant_id:'tenant-b'}},{id:''}]) assert.equal(auditSummaryScope({...actor,...changed}),null);
  assert.equal(auditScopeMatches(scope,auditSummaryScope({...actor,id:'user-b'})),false);
});
test('complete bounded reads request only scoped ID metadata; export aggregates only',async()=>{
  const f=fakeEntities();
  const rows=await collectAuditReviewSummary(f.entities,scope,()=>true,new Date('2026-12-22T02:00:00Z'));
  assert.equal(rows.length,11);
  assert.ok(rows.every(row=>row.count===1 && row.limitation.includes('Internal review only')));
  for(const call of f.calls) { assert.equal(call.query.tenant_id,'tenant-a'); assert.notEqual(call.entity,'LegalRequirement'); if(call.options) assert.deepEqual(call.options.fields,['id','tenant_id']);}
  assert.ok(!JSON.stringify(rows).includes('row-1'));
  assert.ok(!JSON.stringify(rows).includes('tenant-a'));
});
test('scope change, missing tenant, cross-tenant item, denied, count mismatch or capped read reject entire export preparation',async()=>{
  for(const f of [
    fakeEntities({fail:true}),fakeEntities({count:2}),fakeEntities({count:2001}),
    fakeEntities({rows:()=>({items:[{id:'row-1',tenant_id:'tenant-b'}]})}),
    fakeEntities({rows:()=>({items:[{id:'row-1'}]})}),
    fakeEntities({rows:()=>({items:[{id:'row-1',tenant_id:'tenant-a'}],has_more:true})}),
    fakeEntities({count:2,rows:()=>({items:[{id:'row-1',tenant_id:'tenant-a'},{id:'row-1',tenant_id:'tenant-a'}]})}),
  ]) await assert.rejects(()=>collectAuditReviewSummary(f.entities,scope,()=>true));
  let activeChecks=0; const f=fakeEntities();
  await assert.rejects(()=>collectAuditReviewSummary(f.entities,scope,()=>++activeChecks<3));
});
test('download is internal only and occurs after actor/scope recheck and whole summary preparation',()=>{
  const s=fs.readFileSync(new URL('../src/components/compliance/AuditPackButton.jsx',import.meta.url),'utf8');
  assert.match(s,/can\('compliance'\)/);
  assert.match(s,/const rows = await collectAuditReviewSummary[\s\S]+const currentActor = await base44.auth.me\(\)[\s\S]+!ensureCurrentScope\(\)[\s\S]+downloadCsv\('Internal-Compliance-Review-NOT-AUDIT-PACK-/);
  assert.doesNotMatch(s,/downloadAuditPackPdf|employee_name|participant_name|learner_name|certificate_number|Audit pack ready/);
});

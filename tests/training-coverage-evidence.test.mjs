import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateTrainingCoverage,coverageBusinessDate,TRAINING_COVERAGE_ROLES} from '../src/lib/trainingCoverageEvidence.js';
const tenant='ta',today='2027-01-01';
const row=(id,fields={})=>({id,tenant_id:tenant,...fields});
const staff=[row('staff-a',{full_name:'Same Name',status:'Active'}),row('staff-b',{full_name:'Same Name',status:'Active'})];
const modules=[row('module-a',{title:'Same Title',status:'Active'}),row('module-b',{tenant_id:'shared',title:'Same Title',status:'Active'})];
const completion=(changes={})=>row('completion-a',{employee_id:'staff-a',learner_type:'Employee',training_module_id:'module-a',status:'Completed',completed_date:'2026-12-01',expiry_date:'2027-12-01',...changes});
const certificate=(changes={})=>row('certificate-a',{staff_id:'staff-a',training_module_id:'module-a',status:'Current',issue_date:'2026-12-02',expiry_date:'2027-12-01',certificate_number:'CERT-EXAMPLE',issued_by:'Synthetic issuer',...changes});
const run=(completions=[],certificates=[],extra={})=>calculateTrainingCoverage({tenant,today,staff,modules,completions,certificates,...extra});
test('strict stable staff and module references count one observed current pair despite duplicate display names',()=>{
 const result=run([completion()]);
 assert.equal(result.currentPairs.length,1);assert.equal(result.readiness,25);assert.equal(result.currentPairs[0].staffId,'staff-a');
 assert.equal(result.moduleProgress.find(m=>m.id==='module-b').shared,true);
});
test('name-only, title-only, learner-account and conflicting IDs cannot establish coverage',()=>{
 for(const c of [completion({employee_id:undefined,employee_name:'Same Name'}),completion({employee_id:'wrong',employee_name:'Same Name'}),completion({learner_id:'staff-b'}),completion({learner_id:'account-a'}),completion({training_module_id:undefined,module_title:'Same Title'}),completion({training_module_id:'wrong',module_title:'Same Title'}),completion({learner_type:'Participant'})]){
  const result=run([c]);assert.equal(result.currentPairs.length,0);assert.equal(result.unlinkedRecords,1);
 }
 assert.equal(run([],[certificate({staff_id:undefined,staff_name:'Same Name'})]).currentPairs.length,0);
});
test('real date-only completion/issue and recorded expiry required; no inferred date or validity',()=>{
 for(const c of [completion({completed_date:undefined,created_date:'2026-12-10'}),completion({completed_date:'2026-02-30'}),completion({completed_date:'2027-01-02'}),completion({expiry_date:undefined}),completion({expiry_date:'2027-02-30'}),completion({expiry_date:'2026-11-01'})]){
  const result=run([c]);assert.equal(result.currentPairs.length,0);assert.equal(result.unverifiedPairs.length,1);
 }
});
test('pending or revoked certificate never revives older completion and missing review evidence is not current',()=>{
 const pending=run([completion()],[certificate({status:'Pending Verification',issue_date:undefined})]);
 assert.equal(pending.currentPairs.length,0);assert.equal(pending.unverifiedPairs.length,1);
 const revoked=run([completion()],[certificate({status:'Revoked'})]);
 assert.equal(revoked.currentPairs.length,0);assert.equal(revoked.revokedPairs.length,1);
 for(const c of [certificate({certificate_number:''}),certificate({issued_by:undefined})])assert.equal(run([],[c]).unverifiedPairs.length,1);
});
test('archived and unknown status do not count; latest unique actual record date and expiry control the observation',()=>{
 assert.equal(run([completion({status:'Archived'})]).unverifiedPairs.length,1);
 assert.equal(run([completion({status:'Unknown'})]).unverifiedPairs.length,1);
 assert.equal(run([completion({expiry_date:'2026-12-31'})]).expiredPairs.length,1);
 assert.equal(run([completion()],[certificate({status:'Expired'})]).expiredPairs.length,1);
 const tie=run([completion()],[certificate({issue_date:'2026-12-01'})]);
 assert.equal(tie.unverifiedPairs.length,1);assert.equal(tie.currentPairs.length,0);
});
test('recorded current certification requires exact staff/module and actual dates including Brisbane day boundary',()=>{
 const r=run([],[certificate({expiry_date:today,status:'Expiring Soon'})]);
 assert.equal(r.currentPairs.length,1);assert.equal(r.expiring[0].days,0);
 assert.equal(coverageBusinessDate(new Date('2026-12-31T15:00:00Z')),'2027-01-01');
});
test('cross tenant, untagged and duplicate source rows withhold whole observation',()=>{
 for(const extra of [{staff:[row('x',{tenant_id:'other',status:'Active'})]},{modules:[row('m',{tenant_id:'other',status:'Active'})]},{staff:[staff[0],staff[0]]},{certificates:[certificate({tenant_id:'other'})]},{completions:[completion({tenant_id:undefined})]}]){
  assert.throws(()=>run([],[],extra),/could not be verified/);
 }
});
test('empty observed denominator is not measured; unconfirmed pairs do not create current module progress',()=>{
 assert.equal(run([],[],{staff:[]}).readiness,null);assert.equal(run([],[],{modules:[]}).readiness,null);
 const r=run([completion({expiry_date:undefined})]);assert.equal(r.readiness,0);assert.equal(r.moduleProgress[0].done,0);
});
test('active readiness route has explicit intersection roles, epoch remount, fresh actor, minimal projections and no name joins',()=>{
 assert.deepEqual(TRAINING_COVERAGE_ROLES,['admin','Provider Administrator','Compliance Manager','Administration']);
 const source=readFileSync(new URL('../src/components/compliance/ComplianceReadiness.jsx',import.meta.url),'utf8');
 assert.match(source,/key=\{scope\.key\}/);assert.match(source,/base44\.auth\.me\(\)/);
 assert.match(source,/sameClientScope\(scope,getClientTenantContext\(\)\)/);
 assert.match(source,/calculateTrainingCoverage/);assert.doesNotMatch(source,/normaliseName|Verified coverage|created_date|validity_months/);
 assert.match(source,/\['id','tenant_id','full_name','status'\]/);
});

test('unknown older status holds newer positive evidence; explicit archived history remains supported',()=>{
 const newer=certificate();
 assert.equal(run([completion({status:'Unsupported'})],[newer]).unverifiedPairs.length,1);
 assert.equal(run([completion({status:'Archived'})],[newer]).currentPairs.length,1);
});
test('readiness rechecks fresh approved actor after all pages and uses neutral coverage styling',()=>{
 const source=readFileSync(new URL('../src/components/compliance/ComplianceReadiness.jsx',import.meta.url),'utf8');
 assert.match(source,/Promise\.all\([\s\S]*const confirmed=await base44\.auth\.me\(\)[\s\S]*approvedClientScope\(getClientTenantContext\(\),confirmed\)[\s\S]*setCoverage\(calculateTrainingCoverage/);
 assert.match(source,/label="Recorded coverage" neutral/);
});

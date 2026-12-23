import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GOVERNMENT_INTEGRATION_EVIDENCE as rows,evaluateIntegrationEvidence as evaluate,integrationEvidenceTotals as totals} from '../src/lib/governmentIntegrationEvidence.js';
const day='2026-12-23';
test('all five government integrations use documentary evidence gates and do not infer external contracts',()=>{
 assert.equal(new Set(rows.map(r=>r.id)).size,5);
 assert.deepEqual(totals(rows,day),{total:5,contracts:0,testAccess:0,operational:0,currentAttestation:0,marketing:0});
 assert.ok(rows.every(r=>r.status==='blocked'&&r.contractReference===null&&r.marketingApproval===null&&r.source.startsWith('https://')));
});
test('approval alone, connection indication and expired attestation never permit marketing',()=>{
 const approved={...rows[0],status:'fully-operational',contractReference:'synthetic-contract',securityAssessment:'completed-2026-12-01',testAccessDate:'2026-12-02',productionApprovalDate:'2026-12-03',operationalReceipt:'synthetic receipt',attestationSchedule:'annual',attestationValidUntil:'2027-12-01',marketingApproval:'synthetic approval'};
 assert.equal(evaluate(approved,day).permitted,true);
 for(const patch of [{contractReference:null},{marketingApproval:null},{securityAssessment:'not evidenced'},{testAccessDate:'2027-01-01'},{productionApprovalDate:'2026-02-30'},{operationalReceipt:null},{attestationValidUntil:'2026-12-22'},{status:'production-access'}])assert.equal(evaluate({...approved,...patch},day).permitted,false);
});
test('source copy does not claim approved integration or verified payroll in the identified surfaces',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.doesNotMatch(read('src/components/landing/EnterpriseBelowFooterSuite.jsx'),/PRODA & Single Touch Payroll Ready|Immutable Evidence Ledger|Zero-Trust Row-Level Security/);
 assert.doesNotMatch(read('src/components/landing/LandingProductShowcase.jsx'),/verified automatically|Zero Unscreened Shifts/);
 assert.doesNotMatch(read('src/components/invoicing/InvoiceNavigation.jsx'),/Xero sync/);
 assert.match(read('src/components/operations/BestInClassBenchmarkSuite.jsx'),/Do not use to pay staff/);
 assert.match(read('src/pages/CompanySafe.jsx'),/<GovernmentIntegrationEvidence/);
});

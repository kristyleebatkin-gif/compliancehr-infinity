import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {internalNdisAuditManifest} from '../src/lib/ndisAuditManifest.js';
import {auditSummaryScope} from '../src/lib/auditReviewSummary.js';

const actor={id:'a',tenant_id:'tenant-a',role:'Provider Administrator',account_status:'Active',access_approved:true};
const scope=auditSummaryScope(actor);
const calls=[];
const entities=new Proxy({}, {get(_,entity){return {
  count:async query=>{calls.push({entity,query});if(entity==='Policy')throw new Error('denied');return entity==='ParticipantProfile'?0:1;},
  filter:async(query,options)=>{calls.push({entity,query,options});return {items:entity==='ParticipantProfile'?[]:[{id:'PRIVATE-RECORD',tenant_id:'tenant-a',full_name:'PRIVATE-PERSON'}],has_more:false};},
};}});
test('manifest includes every source, unavailable and empty entries, no private values and a reproducible checksum',async()=>{
  const result=await internalNdisAuditManifest(entities,scope,()=>true,new Date('2026-12-31T00:00:00Z'));
  assert.equal(result.payload.registers.length,24);
  assert.equal(result.payload.missingOrUnverified.length,2);
  assert.ok(result.payload.missingOrUnverified.some(x=>x.category==='Policies & procedures'&&x.state==='Unverified'));
  assert.ok(result.payload.missingOrUnverified.some(x=>x.category==='Participant profiles'&&x.state==='No records'));
  assert.equal(result.checksum.value,createHash('sha256').update(JSON.stringify(result.payload)).digest('hex'));
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE-RECORD|PRIVATE-PERSON|tenant-a/);
  for(const call of calls){assert.equal(call.query.tenant_id,'tenant-a');if(call.options)assert.deepEqual(call.options.fields,['id','tenant_id']);}
});
test('metadata owner is blocked and account changes abort manifest construction',async()=>{
  assert.equal(auditSummaryScope({...actor,platform_access_scope:'metadata_owner'}),null);
  let n=0;
  await assert.rejects(()=>internalNdisAuditManifest(entities,scope,()=>++n<3),/Review access changed/);
});
test('Governance export never fetches identifiable records and explicitly labels release hold',()=>{
  const s=readFileSync(new URL('../src/components/governance/NdisAuditPack.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(s,/fetchAllRecords|record\[source.title\]|ndis_number|ready to hand/);
  assert.match(s,/internalNdisAuditManifest/);assert.match(s,/NOT-AUDIT-PACK/);assert.match(s,/base44.auth.me/);
});

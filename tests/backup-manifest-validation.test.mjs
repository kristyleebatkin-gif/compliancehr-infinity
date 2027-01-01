import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackupManifest,computeManifestChecksum,verifyAndRestoreBackup} from '../src/lib/disasterRecoveryAndBackup.js';
const tenant='tenant-a',options={expectedTenantId:tenant};
const scoped=(id,fields={})=>({id,tenant_id:tenant,...fields});
const valid=()=>({ParticipantProfile:[scoped('participant-a',{full_name:'Synthetic'})],ParticipantDocument:[scoped('document-a',{participant_id:'participant-a',title:'Synthetic record'})],StaffProfile:[scoped('staff-a')],EmployeeDocument:[scoped('doc-staff',{employee_id:'staff-a'})]});
const make=payload=>createBackupManifest(payload,{tenant_id:tenant,created_at:'2027-01-01T00:00:00.000Z'});
const rehash=async manifest=>{const {checksum,...core}=manifest;return {...core,checksum:await computeManifestChecksum(core)};};
test('candidate honors actual content and preserves explicit no-restore status even with target store',async()=>{
 const manifest=await make(valid());let calls=0;
 const result=await verifyAndRestoreBackup(manifest,{upsert:async()=>calls++},options);
 assert.equal(result.validationPassed,true);assert.equal(result.verified,false);
 assert.equal(result.restorePerformed,false);assert.equal(calls,0);
 assert.equal(result.proposedCounts.ParticipantDocument,1);
 const noStore=await verifyAndRestoreBackup(manifest,null,options);
 assert.equal(noStore.restorePerformed,false);
});
test('SHA-256 includes all record values, including changes with same ID and timestamp',async()=>{
 const manifest=await make(valid());
 const tampered=structuredClone(manifest);tampered.payload.ParticipantProfile[0].full_name='Changed synthetic value';
 await assert.rejects(verifyAndRestoreBackup(tampered,null,options),/checksum mismatch/);
 assert.match(manifest.checksum,/^sha256-[a-f0-9]{64}$/);
 assert.equal(await computeManifestChecksum({b:1,a:{z:false,k:'x'}}),await computeManifestChecksum({a:{k:'x',z:false},b:1}));
});
test('all tenant rows must be tagged exactly; missing target, wrong tenant and legacy version denied',async()=>{
 const manifest=await make(valid());
 for(const opts of [{},{expectedTenantId:'other'},{expectedTenantId:'shared'}])await assert.rejects(verifyAndRestoreBackup(manifest,null,opts));
 await assert.rejects(verifyAndRestoreBackup({...manifest,version:'1.0'},null,options));
 for(const row of [{id:'foreign',tenant_id:'other'},{id:'untagged'},scoped('bad',{data:{tenant_id:'other'}})]){
  await assert.rejects(make({ParticipantProfile:[row]}));
 }
});
test('duplicate identities, unknown/platform entities and missing parent records rejected before any write',async()=>{
 for(const data of [
  {ParticipantProfile:[scoped('p'),scoped('p')]},
  {User:[scoped('u')]},{UnknownEntity:[scoped('r')]},
  {ParticipantDocument:[scoped('d',{participant_id:'p'})]},
  {EmployeeDocument:[scoped('d',{employee_id:'s'})]},
 ])await assert.rejects(make(data));
 const manifest=await make(valid());let writes=0;
 const altered=structuredClone(manifest);altered.payload.ParticipantDocument[0].participant_id='other-person';
 const forged=await rehash(altered);
 await assert.rejects(verifyAndRestoreBackup(forged,{upsert:async()=>writes++},options),/parent is unresolved/);
 assert.equal(writes,0);
});
test('recomputed content hash cannot bypass count or exact tenant validation',async()=>{
 const manifest=await make(valid());
 const bad=structuredClone(manifest);bad.counts.ParticipantProfile=3;
 await assert.rejects(verifyAndRestoreBackup(await rehash(bad),null,options),/counts/);
 const cross=structuredClone(manifest);cross.payload.ParticipantProfile[0].tenant_id='other';
 await assert.rejects(verifyAndRestoreBackup(await rehash(cross),null,options));
});

test('candidate rejects malformed metadata, sparse arrays and unknown manifest fields',async()=>{
 const payload=valid();
 await assert.rejects(createBackupManifest(payload,{tenant_id:tenant,created_at:'not-a-date'}));
 const malformed=valid();malformed.ParticipantProfile[0].data='not-metadata';
 await assert.rejects(make(malformed));
 const sparse=[];sparse.length=2;sparse[0]='x';sparse.extra='y';
 await assert.rejects(computeManifestChecksum(sparse));
 const manifest=await make(valid());
 for(const altered of [{...manifest,rto_minutes:1},{...manifest,created_at:'invalid'},{...manifest,newField:true}]){
  await assert.rejects(verifyAndRestoreBackup(await rehash(altered),null,options));
 }
});
test('validation snapshots supplied manifest before asynchronous digest, preventing mutation of checked values',async()=>{
 const manifest=await make(valid());
 const suppliedOptions={expectedTenantId:tenant};
 const pending=verifyAndRestoreBackup(manifest,null,suppliedOptions);
 suppliedOptions.expectedTenantId='changed';
 manifest.payload.ParticipantProfile[0].tenant_id='changed';
 manifest.payload.ParticipantProfile.push(scoped('later'));
 const result=await pending;
 assert.equal(result.proposedCounts.ParticipantProfile,1);
 assert.equal(result.restorePerformed,false);
});

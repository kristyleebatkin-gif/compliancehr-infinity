import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {actorScope} from '../src/lib/workflowUiReceipts.js';
import {confirmFabricPublish,readFabricMessage,checkFabricAttemptHistory,fabricStatusLabel} from '../src/lib/automationFabricReceipt.js';
import {createHash} from 'node:crypto';
const user={id:'actor-a',tenant_id:'tenant-a',role:'Compliance Manager',account_status:'Active',access_approved:true};
const scope=actorScope(user);
const event={id:'event-a',event_key:'incident.created',schema_version:2,status:'Active'};
const draft={event_type_id:event.id,payload:{synthetic:true},source_ref:'source-a',occurred_at:'2026-12-31T09:00',connector_id:'connector-a',max_attempts:3};
const key='sha256:'+createHash('sha256').update(JSON.stringify({eventKey:event.event_key,occurredAt:draft.occurred_at,sourceRef:draft.source_ref,tenantId:scope.tenantId})).digest('hex');
const row={id:'message-a',tenant_id:scope.tenantId,message_ref:'MSG-TEST',trace_id:'trace-test',event_key:event.event_key,event_schema_version:2,idempotency_key:key,source_ref:draft.source_ref,connector_id:draft.connector_id,status:'Delivered',direction:'Inbound',published_by_id:user.id,attempts:1,workflow_instance_id:'run-a',delivered_at:'2026-12-31T00:00:03Z'};
const attempt={id:'attempt-a',tenant_id:scope.tenantId,message_id:row.id,message_ref:row.message_ref,trace_id:row.trace_id,attempt_number:1,started_at:'2026-12-31T00:00:01Z',completed_at:'2026-12-31T00:00:02Z',outcome:'Delivered',workflow_instance_id:'run-a'};
const summary=r=>({id:r.id,message_ref:r.message_ref,trace_id:r.trace_id,event_key:r.event_key,status:r.status});
function fixture({record=row,attempts=[attempt],output={saved:true,status:record.status,message:summary(record)},switchAfterWrite=false,readError=false}={}) {
 const calls=[];let wrote=false;
 return {calls,client:{auth:{me:async()=>switchAfterWrite&&wrote?{...user,tenant_id:'other-tenant'}:user},functions:{invoke:async(name,body)=>{
  calls.push(body);if(body.action==='publishEvent'){wrote=true;return {data:output};}
  if(readError)throw Error('synthetic read failure');
  return {data:{saved:true,message:record,attempts}};
 }}}};
}
test('independent exact scoped event readback checks internal attempt only and never delivery',async()=>{
 const {client,calls}=fixture();const r=await confirmFabricPublish(client,scope,draft,event);
 assert.deepEqual(r,{recordChecked:true,duplicate:false,status:'Delivered',messageRef:row.message_ref,traceId:row.trace_id,attemptEvidence:'internal-attempt-recorded',deliveryVerified:false,payloadEquivalenceVerified:false});
 assert.deepEqual(calls.map(x=>x.action),['publishEvent','message']);
 assert.equal(fabricStatusLabel('Delivered'),'Internal route recorded');
});
for(const status of ['Queued','Retrying','Failed','Dead letter','Suppressed','Delivered','Replayed']){
 test('existing event key never claims delivered or original payload equality: '+status,async()=>{
  const record={...row,status,published_by_id:'previous-author'};
  const {client,calls}=fixture({record,output:{saved:true,deduplicated:true,message:summary(record),detail:'This event was already delivered.'}});
  const result=await confirmFabricPublish(client,scope,draft,event);
  assert.equal(result.status,status);assert.equal(result.duplicate,true);assert.equal(result.deliveryVerified,false);assert.equal(result.payloadEquivalenceVerified,false);
  assert.equal(calls.filter(x=>x.action==='publishEvent').length,1);
 });
}
for(const [field,v] of Object.entries({tenant_id:'foreign',idempotency_key:'wrong-key',published_by_id:'other-actor',event_schema_version:3,connector_id:'wrong-connector',source_ref:'wrong-source',direction:'Outbound'})){
 test('publish quarantines persisted mismatch: '+field,async()=>{
  const {client,calls}=fixture({record:{...row,[field]:v}});
  await assert.rejects(()=>confirmFabricPublish(client,scope,draft,event));assert.equal(calls.filter(x=>x.action==='publishEvent').length,1);
 });
}
test('bad echo, wrong reference, lost read and scope change fail before claiming a result',async()=>{
 for(const options of [{output:{saved:true,message:{...summary(row),message_ref:'other-ref'}}},{output:{saved:false,message:summary(row)}},{output:{saved:true,message:summary(row),status:'Queued'}},{readError:true},{switchAfterWrite:true}]){
  const {client,calls}=fixture(options);await assert.rejects(()=>confirmFabricPublish(client,scope,draft,event));assert.equal(calls.filter(x=>x.action==='publishEvent').length,1);
 }
});
test('incomplete, foreign, stale and conflicting attempts cannot prove an internal attempt',()=>{
 for(const rows of [[],[{...attempt,trace_id:'mismatch'}],[{...attempt,outcome:'Retrying'}],[{...attempt,workflow_instance_id:'other-run'}],[{...attempt,completed_at:'not-time'}],[attempt,attempt]]){
  assert.equal(checkFabricAttemptHistory(row,rows),'unconfirmed');
 }
 assert.equal(checkFabricAttemptHistory({...row,status:'Queued',attempts:0},[]),'no-attempt-recorded');
});
test('foreign message detail is refused',async()=>{const {client}=fixture({record:{...row,tenant_id:'foreign'}});await assert.rejects(()=>readFabricMessage(client,scope,row.id));});
test('UI no longer claims the existing key was delivered and latches uncertain writes',()=>{
 const component=fs.readFileSync(new URL('../src/components/fabric/PublishEventDialog.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(component,/Already delivered|result\.detail|delivered once/);
 assert.match(component,/uncertain\.current = true/);assert.match(component,/pending\.current \|\| uncertain\.current/);
 assert.match(component,/External delivery is not verified/);assert.match(component,/Original payload equivalence/);
 const page=fs.readFileSync(new URL('../src/pages/AutomationFabric.jsx',import.meta.url),'utf8');
 assert.match(page,/await confirmFabricPublish\(base44,scope,payload,eventType\)/);assert.match(page,/await readFabricMessage\(base44,scope,row.id\)/);
});

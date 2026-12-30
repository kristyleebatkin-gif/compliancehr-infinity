import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  actorScope, sameActor, requireSameActor, functionData, validatePage, findScopedRecord, assertExactRecord,
  confirmEmployeeGoalCreate, confirmEmployeeGoalProgress, readLegacyHandoverList, confirmLegacyHandover, UNCONFIRMED_WRITE,
} from '../src/lib/workflowUiReceipts.js';
const user = {id:'worker-a', role:'Employee', tenant_id:'tenant-a', account_status:'Active', access_approved:true};
const leader = {...user,role:'Team Leader'};
const person = 'Synthetic participant';
const draft = {goal:'Review communication preference',category:'Review',support_needed:'',target_date:'',progress:20,status:'In Progress'};
const goal = {id:'goal-a',tenant_id:'tenant-a',participant_name:person,...draft,admin_approved:false};
const makeClient = ({actor=user,response={},list=[],accounts=[],failRead=false}) => {
  const calls=[];
  const client={
    auth:{ me:async()=>accounts.length?accounts.shift():actor },
    functions:{invoke:async(name, body)=>{
      calls.push({name,body});
      if(body.action==='list'){
        if(failRead)throw new Error('provider unavailable');
        return {data:Array.isArray(list)?{items:list,has_more:false}:list};
      }
      return {data:response};
    }}
  };
  return {client,calls};
};
test('scope requires approved active identity and rejects conflicting tenant claims', () => {
  assert.deepEqual(actorScope(user),{id:user.id,role:user.role,tenantId:user.tenant_id});
  assert.equal(actorScope({...user,access_approved:false}),null);
  assert.equal(actorScope({...user,data:{tenant_id:'other'}}),null);
  assert.equal(actorScope({...user,tenant_id:null}),null);
  assert.equal(sameActor(actorScope(user),actorScope({...user,role:'Manager'})),false);
});
test('malformed function responses, pages, cross-scope records and repeated cursors cannot prove a write',async()=>{
  for(const invalid of [{},{data:null},{data:{error:'denied'}},{data:[]},{status:404,data:{item:{id:'X'}}}])assert.throws(()=>functionData(invalid));
  for(const invalid of [{items:[]},{items:[],has_more:true},{items:[{},{}],has_more:false},{items:[{id:'a'},{id:'a'}],has_more:false}])assert.throws(()=>validatePage(invalid));
  await assert.rejects(()=>findScopedRecord(async()=>({items:[],has_more:true,next_cursor:'same'}),'wanted'));
  assert.throws(()=>assertExactRecord({...goal,tenant_id:'wrong'},{id:goal.id,tenant_id:'tenant-a'}));
});
test('goal creation requires independent scoped persisted record; missing/mismatched readback is not success',async()=>{
  const scope=actorScope(user);
  for(const options of [{response:{error:'denied'}},{response:{goal:{id:'goal-a'}},list:[]},
    {response:{goal:{id:'goal-a'}},list:[{...goal,tenant_id:'tenant-b'}]},
    {response:{goal:{id:'goal-a'}},list:[{...goal,participant_name:'wrong person'}]},
    {response:{goal:{id:'goal-a'}},list:[{...goal,goal:'wrong text'}]},
    {response:{goal:{id:'goal-a'}},failRead:true}]) {
    const {client,calls}=makeClient(options);
    await assert.rejects(()=>confirmEmployeeGoalCreate(client,scope,'participant-a',person,draft));
    assert.equal(calls.filter(c=>c.body.action==='create').length,1);
  }
  const {client,calls}=makeClient({response:{goal:{id:'goal-a'}},list:[goal]});
  assert.deepEqual(await confirmEmployeeGoalCreate(client,scope,'participant-a',person,draft),goal);
  assert.deepEqual(calls.map(c=>c.body.action),['create','list']);
});
test('goal progress ignores fabricated success and checks exact status and progress persisted, no retry',async()=>{
  for(const options of [{response:{}},{response:{success:true},list:[goal]},{response:{success:true},list:[{...goal,progress:90,status:'Achieved'}]}]){
    const {client,calls}=makeClient(options);
    await assert.rejects(()=>confirmEmployeeGoalProgress(client,actorScope(user),'participant-a',goal,90));
    assert.equal(calls.filter(c=>c.body.action==='progress').length,1);
  }
  const {client}=makeClient({response:{success:true},list:[{...goal,progress:90}]});
  assert.equal((await confirmEmployeeGoalProgress(client,actorScope(user),'participant-a',goal,90)).progress,90);
});
test('account or role switch after attempted create prevents confirmation',async()=>{
  const {client,calls}=makeClient({response:{goal:{id:'goal-a'}},list:[goal],accounts:[user,{...user,id:'worker-b'}]});
  await assert.rejects(()=>confirmEmployeeGoalCreate(client,actorScope(user),'participant-a',person,draft),/could not be independently confirmed/);
  assert.deepEqual(calls.map(c=>c.body.action),['create']);
  await assert.rejects(()=>requireSameActor({auth:{me:async()=>({...user,account_status:'Disabled'})}},actorScope(user)));
});
test('note readback fields validate exact goal, participant, author, tenant, date and attachment',()=>{
  const expected={id:'note-a',goal_id:'goal-a',participant_name:person,tenant_id:'tenant-a',entry_type:'Progress Note',notes:'Synthetic note',file_uri:'private://synthetic',file_name:'test.txt',recorded_date:'2026-12-23',recorded_by:'Synthetic worker'};
  assert.deepEqual(assertExactRecord(expected,expected),expected);
  for(const field of Object.keys(expected).filter(k=>k!=='id'))assert.throws(()=>assertExactRecord({...expected,[field]:'wrong'},expected));
});
const day='2026-12-23';
const handover={id:'handover-a',handover_date:day,sender_id:user.id,sender_name:'Synthetic worker',recipient_id:'leader-b',recipient_name:'Synthetic lead',body:'Synthetic handover note',acknowledged_at:null};
const recipient={id:'leader-b',role:'Administration',name:'Synthetic lead'};
const handoverList=items=>({items,recipients:[recipient],actorId:leader.id});
test('handover independently reads back exact actor/date/body/recipient, rejects wrong or absent receipts',async()=>{
  const scope=actorScope(leader); const fields={recipientId:'leader-b',note:handover.body};
  for(const options of [{response:{}},{response:{item:handover},list:handoverList([])},
    {response:{item:{...handover,recipient_id:'leader-c'}},list:handoverList([handover])},
    {response:{item:handover},list:handoverList([{...handover,body:'wrong'}])},
    {response:{item:handover},list:{...handoverList([handover]),actorId:'wrong'}}]){
    const {client,calls}=makeClient({actor:leader,...options});
    await assert.rejects(()=>confirmLegacyHandover(client,scope,day,'send',fields));
    assert.equal(calls.filter(c=>c.body.action==='send').length,1);
  }
  const {client,calls}=makeClient({actor:leader,response:{item:handover},list:handoverList([handover])});
  assert.deepEqual(await confirmLegacyHandover(client,scope,day,'send',fields),handover);
  assert.deepEqual(calls.map(c=>c.body.action),['send','list']);
});
test('acknowledgement is confirmed only from corresponding persisted recipient record',async()=>{
  const incoming={...handover,sender_id:'leader-b',recipient_id:leader.id,acknowledged_at:'2000-01-01T00:00:00Z'};
  const fields={id:incoming.id};
  const {client}=makeClient({actor:leader,response:{item:incoming},list:handoverList([incoming])});
  assert.equal((await confirmLegacyHandover(client,actorScope(leader),day,'acknowledge',fields)).acknowledged_at,incoming.acknowledged_at);
  const stale=makeClient({actor:leader,response:{item:incoming},list:handoverList([{...incoming,acknowledged_at:null}])});
  await assert.rejects(()=>confirmLegacyHandover(stale.client,actorScope(leader),day,'acknowledge',fields));
});
test('legacy handover list rejects malformed or foreign-actor entries',async()=>{
  const {client}=makeClient({actor:leader,list:handoverList([{...handover,sender_id:'other',recipient_id:'unknown'}])});
  await assert.rejects(()=>readLegacyHandoverList(client,actorScope(leader),day));
});
test('owned UI confirms before clearing draft and avoids automatic mutation retries or delivery claims',()=>{
  const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const goalForm=read('src/components/employee/EmployeeGoalForm.jsx');
  const goalNotes=read('src/components/goals/GoalNotes.jsx');
  const hand=read('src/components/teamleader/SharedHandover.jsx');
  const progress=read('src/components/employee/EmployeeParticipantGoals.jsx');
  assert.ok(goalForm.indexOf('await confirmEmployeeGoalCreate')<goalForm.indexOf('setForm(empty)'));
  assert.ok(goalNotes.indexOf('assertExactRecord(saved')<goalNotes.indexOf("setForm({ entry_type: 'Progress Note', notes: '' });"));
  assert.match(goalNotes,/Save not confirmed/);
  assert.match(goalNotes,/Close without resubmitting/);
  assert.match(hand,/retry: false/);
  assert.match(hand,/sameActor\(submittedScope, currentScope.current\)/);
  assert.doesNotMatch(hand,/Handover sent\./);
  assert.match(progress,/uncertainGoals.current.add\(goal.id\)/);
  assert.match(UNCONFIRMED_WRITE,/Your draft is retained/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  actorScope, sameActor, requireSameActor, functionData, validatePage, findScopedRecord, assertExactRecord,
  confirmEmployeeGoalCreate, confirmEmployeeGoalProgress, readLegacyHandoverList, confirmLegacyHandover, confirmEmployeeMessage, UNCONFIRMED_WRITE, createHandoverWriteGate,
} from '../src/lib/workflowUiReceipts.js';
const user = {id:'worker-a', role:'Employee', tenant_id:'tenant-a', account_status:'Active', access_approved:true};
const leader = {...user,role:'Team Leader'};
const person = 'Synthetic participant';
const draft = {goal:'Review communication preference',category:'Review',support_needed:'',target_date:'',progress:20,status:'In Progress'};
const goal = {id:'goal-a',tenant_id:'tenant-a',participant_name:person,...draft,admin_approved:false};
const makeClient = ({actor=user,response={},list=[],preList,accounts=[],failRead=false}) => {
  const calls=[];let listReads=0;
  const client={
    auth:{ me:async()=>accounts.length?accounts.shift():actor },
    functions:{invoke:async(name, body)=>{
      calls.push({name,body});
      if(body.action==='list'){
        if(failRead)throw new Error('provider unavailable');
        const current=listReads++===0&&preList!==undefined?preList:list;
        return {data:Array.isArray(current)?{items:current,has_more:false}:current};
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
    const {client,calls}=makeClient({actor:leader,preList:handoverList([]),...options});
    await assert.rejects(()=>confirmLegacyHandover(client,scope,day,'send',fields));
    assert.equal(calls.filter(c=>c.body.action==='send').length,1);
  }
  const {client,calls}=makeClient({actor:leader,preList:handoverList([]),response:{item:handover},list:handoverList([handover])});
  assert.deepEqual(await confirmLegacyHandover(client,scope,day,'send',fields),handover);
  assert.deepEqual(calls.map(c=>c.body.action),['list','send','list']);
});
test('acknowledgement is bound to displayed tuple, with exact independent readback and no repeat write',async()=>{
  const incoming={...handover,sender_id:'leader-b',recipient_id:leader.id,acknowledged_at:'2000-01-01T00:00:00Z'};
  const displayed={...incoming,acknowledged_at:null};
  const fields={id:incoming.id,expected:displayed};
  const scope=actorScope(leader);
  const {client,calls}=makeClient({actor:leader,response:{item:incoming},preList:handoverList([displayed]),list:handoverList([incoming])});
  assert.equal((await confirmLegacyHandover(client,scope,day,'acknowledge',fields)).acknowledged_at,incoming.acknowledged_at);
  assert.deepEqual(calls.map(c=>c.body.action),['list','acknowledge','list']);
  const already=makeClient({actor:leader,list:handoverList([incoming])});
  assert.deepEqual(await confirmLegacyHandover(already.client,scope,day,'acknowledge',fields),incoming);
  assert.deepEqual(already.calls.map(c=>c.body.action),['list']);
  const stale=makeClient({actor:leader,response:{item:incoming},preList:handoverList([displayed]),list:handoverList([displayed])});
  await assert.rejects(()=>confirmLegacyHandover(stale.client,scope,day,'acknowledge',fields));
  assert.equal(stale.calls.filter(c=>c.body.action==='acknowledge').length,1);
});
test('stale, missing, changed body/sender/recipient/date before acknowledgment is rejected before writing',async()=>{
  const displayed={...handover,sender_id:'leader-b',recipient_id:leader.id,acknowledged_at:null};
  for(const items of [[],[{...displayed,body:'changed'}],[{...displayed,sender_id:'leader-c'}],[{...displayed,recipient_id:'leader-c'}],[{...displayed,handover_date:'2026-12-24'}]]){
    const m=makeClient({actor:leader,list:handoverList(items)});
    await assert.rejects(()=>confirmLegacyHandover(m.client,actorScope(leader),day,'acknowledge',{id:displayed.id,expected:displayed}));
    assert.equal(m.calls.filter(c=>c.body.action==='acknowledge').length,0);
  }
});
test('handover send rejects recipient not returned by the current scoped list before writing',async()=>{
  const m=makeClient({actor:leader,list:{items:[],recipients:[],actorId:leader.id}});
  await assert.rejects(()=>confirmLegacyHandover(m.client,actorScope(leader),day,'send',{recipientId:'leader-b',note:handover.body}));
  assert.deepEqual(m.calls.map(c=>c.body.action),['list']);
});
test('mounted handover gate synchronously blocks duplicates and cannot be cleared by refresh/date change after uncertainty',()=>{
  const gate=createHandoverWriteGate();
  assert.equal(gate.begin(),true);assert.equal(gate.begin(),false);assert.equal(gate.blocked(),true);
  gate.settle(false);assert.equal(gate.begin(),true);
  gate.settle(true);assert.equal(gate.blocked(),true);assert.equal(gate.begin(),false);
  gate.settle(false);assert.equal(gate.begin(),false);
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
  assert.doesNotMatch(hand,/mutation\.reset/);
  assert.match(hand,/!isPending&&!isError&&!isFetching/);
  assert.match(hand,/gate\.current\.begin\(\)/);
  assert.match(hand,/expected: \{ id:item.id, handover_date:item.handover_date, body:item.body/);
  assert.match(progress,/uncertainGoals.current.add\(goal.id\)/);
  assert.match(UNCONFIRMED_WRITE,/Your draft is retained/);
});

const messageDraft = {action:'message', subject:' Synthetic subject ', body:' Synthetic body ', recipients:['TEST@EXAMPLE.INVALID','test@example.invalid'], emailCopy:false,emailMode:false};
const messageRow = {id:'msg-a',tenant_id:user.tenant_id,employee_author_id:user.id,entry_kind:'Message',subject:'Synthetic subject',body:'Synthetic body',recipient_emails:['test@example.invalid']};
test('employee message confirms exact independently read sent record and does not claim delivery',async()=>{
  const {client,calls}=makeClient({response:{record:{id:messageRow.id}},list:[messageRow]});
  assert.deepEqual(await confirmEmployeeMessage(client,actorScope(user),messageDraft),{record:messageRow,emailRequested:false,emailFailureReported:false});
  assert.deepEqual(calls.map(c=>c.body.action),['message','list']);
  assert.equal(calls[1].body.view,'sent');
  assert.deepEqual(calls[0].body.values.recipients,['test@example.invalid']);
});
test('employee message uncertain responses, missing and malformed readback, foreign author, tenant, and divergent content never confirm or replay',async()=>{
  const mismatches = [
    {...messageRow,tenant_id:'tenant-b'}, {...messageRow,employee_author_id:'worker-b'},
    {...messageRow,subject:'changed'}, {...messageRow,body:'changed'}, {...messageRow,entry_kind:'Video Call'},
    {...messageRow,recipient_emails:['other@example.invalid']}, {...messageRow,recipient_emails:['test@example.invalid','test@example.invalid']},
    {...messageRow,parent_id:'unexpected'},
  ];
  const badOptions = [
    {response:{}},{response:{error:'denied'}},{response:{record:{id:'msg-a'}},list:[]},
    {response:{record:{id:'msg-a'}},list:{items:[messageRow],has_more:true}},
    {response:{record:{id:'msg-a'}},failRead:true},
    ...mismatches.map(row=>({response:{record:{id:'msg-a'}},list:[row]})),
    {response:{record:{id:'msg-a'}},list:[messageRow,{...messageRow,id:'other',tenant_id:'tenant-b'}]},
  ];
  for (const options of badOptions) {
    const {client,calls}=makeClient(options);
    await assert.rejects(()=>confirmEmployeeMessage(client,actorScope(user),messageDraft),/could not be independently confirmed/);
    assert.equal(calls.filter(c=>c.body.action==='message').length,1);
  }
});
test('employee message rejects unapproved before write and actor change after write',async()=>{
  const denied=makeClient({actor:{...user,access_approved:false}});
  await assert.rejects(()=>confirmEmployeeMessage(denied.client,actorScope(user),messageDraft));
  assert.equal(denied.calls.length,0);
  const changed=makeClient({response:{record:{id:'msg-a'}},list:[messageRow],accounts:[user,{...user,id:'worker-b'}]});
  await assert.rejects(()=>confirmEmployeeMessage(changed.client,actorScope(user),messageDraft));
  assert.deepEqual(changed.calls.map(c=>c.body.action),['message']);
});
test('employee email-copy report is distinct from a saved record and not a delivery receipt',async()=>{
  const draft={...messageDraft,emailCopy:true,emailMode:true};
  const row={...messageRow,entry_kind:'Email'};
  for (const [email,failed] of [[{sent:true,failed:[]},false],[{sent:true,failed:['test@example.invalid']},true],[null,false]]) {
    const {client}=makeClient({response:{record:{id:row.id},email},list:[row]});
    const outcome=await confirmEmployeeMessage(client,actorScope(user),draft);
    assert.equal(outcome.emailRequested,true);
    assert.equal(outcome.emailFailureReported,failed);
    assert.equal('delivered' in outcome,false);
  }
});
test('employee video and reply must match the exact generated URL, parent ID and recipient',async()=>{
  const link='https://meet.jit.si/chr-12345678-1234-1234-1234-123456789abc';
  const vd={...messageDraft,action:'video',body:''};
  const vr={...messageRow,entry_kind:'Video Call',body:link};
  const video=makeClient({response:{record:{id:vr.id,body:link}},list:[vr]});
  assert.equal((await confirmEmployeeMessage(video.client,actorScope(user),vd)).record.body,link);
  const swapped=makeClient({response:{record:{id:vr.id,body:'https://example.invalid/' }},list:[vr]});
  await assert.rejects(()=>confirmEmployeeMessage(swapped.client,actorScope(user),vd));
  const reply={...messageDraft,action:'reply',replyTo:{id:'parent-a',tenant_id:user.tenant_id,sender_email:'reply@example.invalid'}};
  const rr={...messageRow,parent_id:'parent-a',recipient_emails:['reply@example.invalid']};
  const good=makeClient({response:{record:{id:rr.id}},list:[rr]});
  assert.equal((await confirmEmployeeMessage(good.client,actorScope(user),reply)).record.parent_id,'parent-a');
  const wrong=makeClient({response:{record:{id:rr.id}},list:[{...rr,parent_id:'other'}]});
  await assert.rejects(()=>confirmEmployeeMessage(wrong.client,actorScope(user),reply));
  const foreign=makeClient({response:{record:{id:rr.id}},list:[rr]});
  await assert.rejects(()=>confirmEmployeeMessage(foreign.client,actorScope(user),{...reply,replyTo:{...reply.replyTo,tenant_id:'tenant-b'}}));
  assert.equal(foreign.calls.length,0);
});
test('employee message UI locks unresolved writes, clears only after readback, and keeps refresh errors separate',()=>{
  const source=fs.readFileSync(new URL('../src/components/employee/EmployeeMessageForm.jsx',import.meta.url),'utf8');
  assert.ok(source.indexOf('await confirmEmployeeMessage')<source.indexOf("setBody(''); setSubject('')"));
  assert.ok(source.indexOf("setBody(''); setSubject('')")<source.indexOf('await client.invalidateQueries'));
  assert.match(source,/locked\.current \|\| uncertain/);
  assert.match(source,/setUncertain\(attempted\)/);
  assert.match(source,/disabled=\{busy \|\| uncertain/);
  assert.match(source,/Delivery is not verified/);
  assert.doesNotMatch(source,/recipient inboxes/);
});

test('employee message scans bounded pages and refuses repeated cursor without replaying write',async()=>{
  for(const missing of [false,true]){
    const calls=[];
    const client={auth:{me:async()=>user},functions:{invoke:async(name,request)=>{
      calls.push(request);
      if(request.action==='message')return {data:{record:{id:messageRow.id}}};
      return {data:request.cursor===null||missing
        ? {items:[{...messageRow,id:'older'}],has_more:true,next_cursor:'page-2'}
        : {items:[messageRow],has_more:false}};
    }}};
    if(missing)await assert.rejects(()=>confirmEmployeeMessage(client,actorScope(user),messageDraft));
    else assert.equal((await confirmEmployeeMessage(client,actorScope(user),messageDraft)).record.id,messageRow.id);
    assert.deepEqual(calls.map(c=>c.action),['message','list','list']);
  }
});

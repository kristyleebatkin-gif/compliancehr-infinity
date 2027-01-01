import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {actorScope, confirmEmployeeNote, confirmEmployeeTeamMessage, UNCONFIRMED_WRITE} from '../src/lib/workflowUiReceipts.js';
const actor={id:'worker-a',tenant_id:'tenant-a',role:'Employee',account_status:'Active',access_approved:true};
const scope=actorScope(actor);
const note={participantId:'participant-a',participantName:'Synthetic participant',kind:'Shift Note',subject:'',body:'  Synthetic note  ',date:'2026-12-31',details:{goal_id:'goal-a',note_type:'Progress Notes',shift_type:'Day',travel_km:'2.5',issues_concerns:'Review',medication_supervised:'Yes'},attachments:[{name:'test.txt',uri:'private://synthetic'}]};
const row={id:'note-a',tenant_id:'tenant-a',employee_author_id:'worker-a',entry_kind:'Shift Note',person_type:'Participant',person_name:note.participantName,staff_involved:['Synthetic worker'],subject:'Progress Notes - Synthetic participant',body:'Synthetic note',entry_date:note.date,note_type:'Progress Notes',travel_km:2.5,shift_type:'Day',issues_concerns:'Review',medication_supervised:'Yes',attachments_json:JSON.stringify(note.attachments)};
const team={id:'team-a',tenant_id:'tenant-a',employee_author_id:'worker-a',entry_kind:'Team Banter',person_type:'General',person_name:'',note_type:'',subject:'Hello team',body:'Hello team'};
const shout={...team,person_type:'Employee',person_name:'Synthetic teammate',note_type:'Shoutout',subject:'Shoutout for Synthetic teammate',body:'Shoutout to Synthetic teammate: Hello team'};
function fake({record=row,items=[record],ack={record:{id:record.id}},switchAfterWrite=false,readError=false}={}) {
  const calls=[]; let wrote=false;
  return {calls,client:{auth:{me:async()=>switchAfterWrite&&wrote?{...actor,tenant_id:'tenant-b'}:actor},functions:{invoke:async(name,body)=>{
    calls.push(body);
    if(body.action==='list'){if(readError)throw Error('unavailable');return {data:{items,has_more:false}};}
    wrote=true;return {data:ack};
  }}}};
}
test('participant note requires independent exact authored receipt; goal request is not goal proof',async()=>{
  const {client,calls}=fake({ack:{record:{id:row.id},warnings:['synthetic warning']}});
  const result=await confirmEmployeeNote(client,scope,note);
  assert.deepEqual(result,{record:row,goalRequested:true,warningReported:true});
  assert.deepEqual(calls.map(x=>x.action),['note','list']);
  assert.equal(calls[1].view,'sent'); assert.equal(calls[0].values.goal_id,'goal-a');
});
test('own employee log uses exact staff-name self-consistency and default category',async()=>{
  const own={...row,entry_kind:'Employee Log',person_type:'Employee',person_name:'Synthetic worker',note_type:'Employee Log',log_type:'General Administration',subject:'Employee Log - Synthetic worker',travel_km:0,shift_type:'',issues_concerns:'',medication_supervised:'',attachments_json:'[]'};
  const {client}=fake({record:own});
  assert.equal((await confirmEmployeeNote(client,scope,{...note,kind:'Employee Log',participantId:'',participantName:'',details:{},attachments:[]})).record.id,own.id);
});
for(const [field,value] of Object.entries({tenant_id:'tenant-b',employee_author_id:'worker-b',entry_kind:'Employee Log',person_type:'Employee',person_name:'Another person',staff_involved:[],subject:'Wrong',body:'Wrong',entry_date:'2026-12-30',note_type:'Shift Note',travel_km:99,issues_concerns:'Wrong',medication_supervised:'No',attachments_json:'[]'})){
  test('note denies mismatch: '+field,async()=>{
    const {client,calls}=fake({items:[{...row,[field]:value}]});
    await assert.rejects(()=>confirmEmployeeNote(client,scope,note));
    assert.equal(calls.filter(x=>x.action==='note').length,1);
  });
}
test('note missing readback, malformed response, failed read and scope switch retain uncertainty with no repeated write',async()=>{
  for(const options of [{items:[]},{ack:{record:{}}},{switchAfterWrite:true},{readError:true},{items:[row,{...row,id:'foreign',tenant_id:'tenant-b'}]}]){
    const {client,calls}=fake(options);
    await assert.rejects(()=>confirmEmployeeNote(client,scope,note));
    assert.equal(calls.filter(x=>x.action==='note').length,1);
  }
});
test('team post and shoutout each require independently read exact record',async()=>{
  for(const [record,fields] of [[team,{body:' Hello team '}],[shout,{body:'Hello team',staffId:'staff-a',staffName:'Synthetic teammate'}]]){
    const {client,calls}=fake({record});
    assert.deepEqual(await confirmEmployeeTeamMessage(client,scope,fields),record);
    assert.deepEqual(calls.map(x=>x.action),['banter','list']);
  }
});
for(const [field,value] of Object.entries({tenant_id:'foreign',employee_author_id:'wrong',person_name:'wrong',person_type:'Employee',note_type:'Shoutout',subject:'Wrong',body:'Wrong',entry_kind:'Message'})){
  test('team post denies mismatch: '+field,async()=>{
    const {client,calls}=fake({record:team,items:[{...team,[field]:value}]});
    await assert.rejects(()=>confirmEmployeeTeamMessage(client,scope,{body:'Hello team'}),{message:UNCONFIRMED_WRITE});
    assert.equal(calls.filter(x=>x.action==='banter').length,1);
  });
}
test('team post fails closed on absent receipt or switched actor',async()=>{
  for(const opts of [{record:team,items:[]},{record:team,switchAfterWrite:true}]){
    const {client,calls}=fake(opts);
    await assert.rejects(()=>confirmEmployeeTeamMessage(client,scope,{body:'Hello team'}));
    assert.equal(calls.filter(x=>x.action==='banter').length,1);
  }
});
test('employee form source gates draft clearing on independent proof and blocks blind retries; auto-follow-up writes withheld',()=>{
  const source=name=>fs.readFileSync(new URL('../src/components/employee/'+name+'.jsx',import.meta.url),'utf8');
  const notes=source('EmployeeCommunicationNotes'),team=source('EmployeeTeamMessages');
  for(const [form,method,clear] of [[notes,'await confirmEmployeeNote','setBody(\'\')'],[team,'await confirmEmployeeTeamMessage','setText(\'\')']]){
    assert.ok(form.indexOf(method)<form.indexOf(clear));
    assert.match(form,/inFlight\.current \|\| uncertain\.current/);
    assert.match(form,/uncertain\.current = true/);
    assert.match(form,/scope\.tenantId/);
  }
  assert.match(notes,/noteGoalFree/);
  assert.doesNotMatch(source('EmployeeNoteDetails'),/base44|useQuery|goal_id/);
  assert.doesNotMatch(notes,/processShiftNoteAutoTriggersOnSave|onAutoCreateActionsChange|onAutoCreateRisksChange/);
  assert.match(notes,/No automatic risk or task creation was attempted/);
  for(const component of ['EmployeeCommunicationList','EmployeeParticipantSelect']){
    const form=source(component); assert.match(form,/scope\?\.tenantId/); assert.match(form,/scope\?\.role/);
  }
});

test('own note with unexpected persisted goal or claimed progress marker is unconfirmed',async()=>{
 const own={...row,entry_kind:'Employee Log',person_type:'Employee',person_name:'Synthetic worker',note_type:'Employee Log',log_type:'General Administration',subject:'Employee Log - Synthetic worker',travel_km:0,shift_type:'',issues_concerns:'',medication_supervised:'',attachments_json:'[]'};
 const draft={...note,kind:'Employee Log',participantId:'',participantName:'',details:{},attachments:[]};
 for(const bad of [{goal:'Unexpected goal'},{goal_note_created:true}]){
  const {client,calls}=fake({record:{...own,...bad}});await assert.rejects(()=>confirmEmployeeNote(client,scope,draft));assert.equal(calls.filter(x=>x.action==='note').length,1);
 }
});

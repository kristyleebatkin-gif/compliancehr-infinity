import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {legacyGoalScope,readLegacyGoalReview,participantProgressContext,readParticipantProgress,rosterGoalLabel,canRetainRosterGoal,noteGoalFree} from '../src/lib/goalLineageHold.js';

const manager={id:'manager',role:'Provider Administrator',tenant_id:'tenant-a',email:'manager@example.invalid',account_status:'Active',access_approved:true};
const profile={id:'participant-a',tenant_id:'tenant-a',status:'Active',admin_approved:true,full_name:'Same name',email:'participant@example.invalid',support_team:['worker']};
const own={...manager,id:'participant-user',role:'Participant',email:profile.email,personal_participant_profile_id:profile.id};
const row={id:'goal-a',tenant_id:'tenant-a',participant_id:profile.id,goal:'Recorded goal',progress_pct:74,progress_towards_goal:'Recorded summary',participant_user_id:own.id,team_worker_ids:['worker']};
const legacy={id:'legacy-a',tenant_id:'tenant-a',participant_name:'Same name',goal:'Recorded goal',progress:42};
const page=(items,has_more=false,next_cursor=null)=>({items,has_more,next_cursor});
function fixture({user=manager,goalPage=page([row]),legacyPage=page([legacy]),profilePage=page([profile]),auth,onRead}={}){
 const calls=[];
 const client={auth:{me:async()=>auth?auth():user},entities:{
  ParticipantProfile:{filter:async(q,o)=>{calls.push(['profile',q,o]);return profilePage}},
  ParticipantGoalProgress:{filter:async(q,o)=>{calls.push(['progress',q,o]);onRead?.();return goalPage}},
  Goal:{filter:async(q,o)=>{calls.push(['legacy',q,o]);onRead?.();return legacyPage}}
 }};
 return {client,calls};
}
test('legacy review exact tenant and bounded partial, not name association or complete register',async()=>{
 const scope=legacyGoalScope(manager),f=fixture({legacyPage:page([legacy],true,'next')});
 const result=await readLegacyGoalReview(f.client,scope,()=>scope);
 assert.equal(result.partial,true);assert.equal(result.items[0].participant_name,'Same name');
 assert.deepEqual(f.calls,[['legacy',{tenant_id:'tenant-a'},{sort:'-created_date',limit:50}]]);
});
test('legacy rejects participant, employee, worker and inactive or malformed actor before querying',async()=>{
 for(const u of [{...manager,role:'Employee'},{...manager,role:'Support Worker'},own,{...manager,access_approved:false},{...manager,email:'bad'}]){
  const f=fixture({user:u});const scope=legacyGoalScope(u);assert.equal(scope,null);await assert.rejects(readLegacyGoalReview(f.client,scope,()=>scope));assert.equal(f.calls.length,0);
 }
});
for(const bad of [page([{...legacy,tenant_id:'foreign'}]),page([legacy,legacy]),page([],true,'next'),{items:[legacy]}]){
 test('legacy fails closed on foreign, duplicate or invalid page '+JSON.stringify(bad),async()=>{
  const scope=legacyGoalScope(manager),f=fixture({legacyPage:bad});await assert.rejects(readLegacyGoalReview(f.client,scope,()=>scope));
 });
}
test('legacy discards result if mounted or signed in actor changes',async()=>{
 let current=legacyGoalScope(manager);const original=current;
 const f=fixture({onRead:()=>{current=null}});await assert.rejects(readLegacyGoalReview(f.client,original,()=>current));
 let user=manager;const g=fixture({auth:()=>user,onRead:()=>{user={...manager,access_approved:false}}});await assert.rejects(readLegacyGoalReview(g.client,original,()=>original));
});
test('participant progress uses stored exact ID, current profile and bounded page',async()=>{
 const context=participantProgressContext(manager,profile),f=fixture({goalPage:page([row],true,'next')});
 const result=await readParticipantProgress(f.client,context,()=>context);
 assert.equal(result.partial,true);assert.equal(result.items[0].progress,74);
 assert.deepEqual(f.calls.filter(c=>c[0]==='progress'),[['progress',{tenant_id:'tenant-a',participant_id:profile.id},{sort:'-date',limit:50}]]);
 assert.equal(f.calls.filter(c=>c[0]==='profile').length,2);assert.equal(Object.hasOwn(result.items[0],'participant_user_id'),false);
});
test('participant identity requires exact link, not display name or other same-name profile',()=>{
 assert.equal(participantProgressContext(manager,{full_name:profile.full_name}),null);
 assert.equal(participantProgressContext(manager,{...profile,tenant_id:'foreign'}),null);
 assert.equal(participantProgressContext(own,{...profile,id:'participant-b'}),null);
 assert.equal(participantProgressContext({...own,data:{personal_participant_profile_id:'participant-b'}},profile),null);
 assert.equal(participantProgressContext(own).participantId,profile.id);
});
test('participant progress self requires exact record account; worker requires both profile and row grants',async()=>{
 for(const u of [own,{...manager,id:'worker',role:'Support Worker'}]){
  const context=participantProgressContext(u,profile),f=fixture({user:u});
  assert.equal((await readParticipantProgress(f.client,context,()=>context)).items.length,1);
  const g=fixture({user:u,goalPage:page([{...row,participant_user_id:'other',team_worker_ids:['other']}])});await assert.rejects(readParticipantProgress(g.client,context,()=>context));
 }
});
test('progress rejects foreign tenant, wrong or missing stable subject, duplicate and invalid pages',async()=>{
 for(const bad of [page([{...row,tenant_id:'foreign'}]),page([{...row,participant_id:'participant-b'}]),page([{...row,participant_id:undefined}]),page([row,row]),page([],true,'next'),{items:[row]}]){
  const ctx=participantProgressContext(manager,profile),f=fixture({goalPage:bad});await assert.rejects(readParticipantProgress(f.client,ctx,()=>ctx));
 }
});
test('profile exact check rejects misplaced or missing rows before reading goal progress',async()=>{
 for(const bad of [page([]),page([{...profile,id:'participant-b'}]),page([{...profile,tenant_id:'foreign'}])]){
  const ctx=participantProgressContext(manager,profile),f=fixture({profilePage:bad});await assert.rejects(readParticipantProgress(f.client,ctx,()=>ctx));assert.equal(f.calls.some(c=>c[0]==='progress'),false);
 }
});
test('progress discards result on actor or selected profile change',async()=>{
 const ctx=participantProgressContext(manager,profile);let current=ctx;
 const f=fixture({onRead:()=>{current={...ctx,participantId:'participant-b'}}});await assert.rejects(readParticipantProgress(f.client,ctx,()=>current));
 let user=manager;const g=fixture({auth:()=>user,onRead:()=>{user={...manager,access_approved:false}}});await assert.rejects(readParticipantProgress(g.client,ctx,()=>ctx));
});
test('roster retains only explicitly unchanged historical label on same existing shift or accepts clear',()=>{
 const args={editing:true,previousParticipant:'Same name',previousGoal:'Old label',participant:'Same name',requestedGoal:'Old label'};
 assert.deepEqual(rosterGoalLabel(args),{allowed:true,label:'Old label'});
 for(const change of [{editing:false},{participant:'Different name'},{requestedGoal:'Different goal'},{requestedGoal:17}])assert.deepEqual(rosterGoalLabel({...args,...change}),{allowed:false});
 assert.deepEqual(rosterGoalLabel({...args,participant:'Different name',requestedGoal:''}),{allowed:true,label:''});
});
test('note guard rejects all requested goal links and any employee-person association',()=>{
 assert.equal(noteGoalFree({goal:'',goal_id:'',employeeOwnOnly:true,participantId:''}),true);
 assert.equal(noteGoalFree({goal:'legacy name'}),false);assert.equal(noteGoalFree({goal_id:'goal-a'}),false);
 assert.equal(noteGoalFree({goal:0}),false);assert.equal(noteGoalFree({employeeOwnOnly:true,participantId:'participant-a'}),false);
});
test('mounted unsafe goal and diary paths no longer query by name or create goal progress; regular note save remains',()=>{
 const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
 for(const p of ['pages/GoalProgress.jsx','pages/StaffHome.jsx','components/participants/ParticipantRecordsTab.jsx','components/communications/ProfileCommDiary.jsx','components/rostering/ShiftForm.jsx','components/employee/EmployeeNoteDetails.jsx','components/employee/EmployeeParticipantGoals.jsx','components/employee/EmployeeGoalNotes.jsx','components/employee/EmployeeGoalForm.jsx','components/goals/GoalNotes.jsx','components/communications/ShiftNotes.jsx']){
  assert.doesNotMatch(read(p),/entities\.Goal\.filter|GoalProgressNote\.(?:create|update)|functions\.invoke\(['"]employeeGoals/);
 }
 const roster=read('components/rostering/ShiftForm.jsx');assert.match(roster,/rosterGoalLabel/);assert.match(roster,/Clear historical goal label/);
 const note=read('components/communications/ShiftNotes.jsx');assert.match(note,/goal_note_created: false/);assert.match(note,/dao: base44\.entities\.CommunicationEntry/);
 const consolidation=read('components/operations/CanonicalRegisterDeduplicationBar.jsx');assert.doesNotMatch(consolidation,/bulkCreate|base44\.entities|100%/);assert.match(consolidation,/Not verified/);
});

test('auditor and participant cannot substitute team membership for their specific row grants',async()=>{
 const aud={...manager,id:'auditor',role:'Auditor',personal_participant_profile_id:profile.id,email:profile.email};
 for(const [u,p,r] of [[aud,{...profile,audit_consent:'Audit consent received'},{...row,team_worker_ids:[aud.id],audit_consent:'Declined'}],[own,profile,{...row,team_worker_ids:[own.id],participant_user_id:'other'}],[aud,{...profile,audit_consent:'Declined'},{...row,audit_consent:'Audit consent received'}]]){
  const ctx=participantProgressContext(u,p),f=fixture({user:u,profilePage:page([p]),goalPage:page([r])});
  await assert.rejects(readParticipantProgress(f.client,ctx,()=>ctx));
 }
});
test('historical roster label cannot move to a new same-name stable profile or copied shift',()=>{
 const prev={id:'shift-a',participant_id:'participant-a',participant_name:'Same name',participant_goal:'Historical'};
 assert.equal(canRetainRosterGoal(prev,{...prev}),true);
 assert.equal(canRetainRosterGoal(prev,{...prev,participant_id:'participant-b'}),false);
 assert.equal(canRetainRosterGoal({...prev,participant_id:undefined},prev),false);
 assert.equal(canRetainRosterGoal(null,prev),false);
 assert.equal(canRetainRosterGoal(null,{...prev,participant_goal:''}),true);
 const source=readFileSync(new URL('../src/pages/Rostering.jsx',import.meta.url),'utf8');
 assert.ok(source.indexOf('canRetainRosterGoal(editingShift,scopedData)')<source.indexOf('base44.entities.Shift.update(editingShift.id'));
 assert.match(source,/toCreate.some\(shift=>!canRetainRosterGoal\(null,shift\)\)/);
});

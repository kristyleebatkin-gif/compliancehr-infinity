import {assertEquals} from "jsr:@std/assert";
import {reconcileEmployeeLinkage} from "../../base44/shared/employeeGoalCommunicationLinkage.ts";
const tenant='tenant-a', stamp='2026-12-31T00:00:01Z';
const row=(id:string,rest:Record<string,unknown>={}):{id:string;tenant_id:string;updated_date:string;[key:string]:unknown}=>({id,tenant_id:tenant,updated_date:stamp,...rest});
const table=(rows:ReturnType<typeof row>[])=>({complete:true,rows});
function fixture(){
 const account=(id:string,role:string,rest:Record<string,unknown>={})=>row(id,{role,account_status:'Active',access_approved:true,...rest});
 const accounts=[account('reviewer-a','Compliance Manager'),account('reviewer-b','Management'),account('worker-a','Employee',{personal_staff_profile_id:'staff-a'}),account('participant-user','Participant',{personal_participant_profile_id:'person-a'})];
 const members=accounts.map((a,i)=>row('member-'+i,{user_id:a.id,status:'Active',membership_role:a.role}));
 const staff=[row('staff-a',{full_name:'Synthetic worker',status:'Active'}),row('staff-b',{full_name:'Other worker',status:'Active'})];
 const participants=[row('person-a',{full_name:'Synthetic participant',status:'Active',admin_approved:true}),row('person-b',{full_name:'Synthetic participant',status:'Active',admin_approved:true})];
 const goals=[row('goal-a',{participant_name:'Synthetic participant',goal:'Synthetic goal'})];
 const goalNotes=[row('progress-a',{goal_id:'goal-a',participant_name:'Synthetic participant',participant_user_id:'participant-user'})];
 const communications=[row('note-a',{entry_kind:'Shift Note',person_type:'Participant',person_name:'Synthetic participant',employee_author_id:'worker-a',goal:'Synthetic goal'}),row('shout-a',{entry_kind:'Team Banter',note_type:'Shoutout',person_type:'Employee',person_name:'Other worker',employee_author_id:'worker-a'}),row('own-a',{entry_kind:'Employee Log',person_type:'Employee',person_name:'Synthetic worker',employee_author_id:'worker-a'})];
 const att=(record_kind:'Goal'|'GoalProgressNote'|'CommunicationEntry',record_id:string,subject_kind:'ParticipantProfile'|'StaffProfile',subject_id:string,goal_id?:string)=>({tenant_id:tenant,source:'independently-reviewed-stable-reference' as const,record_kind,record_id,record_version:stamp,subject_kind,subject_id,evidence_id:'evidence-'+record_id,reviewer_id:'reviewer-a',verifier_id:'reviewer-b',...(goal_id?{goal_id}:{})});
 return {tenant,asOf:'2026-12-31',source:'trusted-complete-tenant-snapshot' as const,tables:{accounts:table(accounts),memberships:table(members),staff:table(staff),participants:table(participants),goals:table(goals),goalNotes:table(goalNotes),communications:table(communications)},attestations:[att('Goal','goal-a','ParticipantProfile','person-a'),att('CommunicationEntry','note-a','ParticipantProfile','person-a','goal-a'),att('CommunicationEntry','shout-a','StaffProfile','staff-b'),att('CommunicationEntry','own-a','StaffProfile','staff-a'),att('GoalProgressNote','progress-a','ParticipantProfile','person-a','goal-a')]};
}
Deno.test('explicit independently attested stable IDs, same-name profiles and linked account yield candidates but no write authority',()=>{
 const input=fixture();const before=JSON.stringify(input);const result=reconcileEmployeeLinkage(input);
 assertEquals(result.state,'candidate_snapshot_checked');assertEquals(result.candidates?.length,5);assertEquals(result.writeAuthorized,false);assertEquals(JSON.stringify(input),before);
 assertEquals(result.candidates?.find(x=>x.record_id==='progress-a')?.subject_id,'person-a');
 assertEquals(JSON.stringify(result).includes('Synthetic'),false);
});
const variants:Array<[string,(f:ReturnType<typeof fixture>)=>void,string]>=[
 ['missing attestation',f=>{f.attestations.shift()},'review_required'],
 ['duplicate attestation',f=>{f.attestations.push({...f.attestations[0]})},'review_required'],
 ['renamed person',f=>{f.tables.participants.rows[0]={...f.tables.participants.rows[0],full_name:'Changed'}},'review_required'],
 ['unapproved person',f=>{f.tables.participants.rows[0]={...f.tables.participants.rows[0],admin_approved:false}},'review_required'],
 ['wrong note goal',f=>{f.attestations[1].goal_id='wrong-goal'},'review_required'],
 ['other same-name participant for note',f=>{f.attestations[1].subject_id='person-b'},'review_required'],
 ['missing independent progress-note evidence',f=>{f.attestations.pop()},'review_required'],
 ['duplicate progress-note evidence',f=>{f.attestations.push({...f.attestations[4]})},'review_required'],
 ['stale progress-note evidence',f=>{f.attestations[4].record_version='2026-12-30T00:00:00Z'},'review_required'],
 ['same-name wrong progress-note subject',f=>{f.attestations[4].subject_id='person-b'},'review_required'],
 ['wrong attested progress-note parent',f=>{f.attestations[4].goal_id='different'},'review_required'],
 ['wrong participant account',f=>{f.tables.goalNotes.rows[0]={...f.tables.goalNotes.rows[0],participant_user_id:'worker-a'}},'review_required'],
 ['incomplete page',f=>{f.tables.staff.complete=false},'unavailable'],
 ['foreign row',f=>{f.tables.staff.rows[0]={...f.tables.staff.rows[0],tenant_id:'foreign'}},'unavailable'],
 ['duplicate row',f=>{f.tables.goals.rows.push({...f.tables.goals.rows[0]})},'unavailable'],
 ['orphan attestation',f=>{f.attestations[0].record_id='missing'},'unavailable'],
 ['same reviewer twice',f=>{f.attestations[0].verifier_id=f.attestations[0].reviewer_id},'review_required'],
 ['expired membership',f=>{f.tables.memberships.rows[0]={...f.tables.memberships.rows[0],ends_on:'2026-12-30'}},'review_required'],
 ['revoked reviewer',f=>{f.tables.accounts.rows[0]={...f.tables.accounts.rows[0],access_approved:false}},'review_required'],
 ['stale row version',f=>{f.attestations[0].record_version='2026-12-30T00:00:00Z'},'review_required'],
 ['unknown author',f=>{f.tables.communications.rows[0]={...f.tables.communications.rows[0],employee_author_id:'other'}},'review_required'],
 ['conflicting author link',f=>{f.tables.accounts.rows[2]={...f.tables.accounts.rows[2],data:{personal_staff_profile_id:'staff-b'}}},'review_required'],
 ['wrong own-log subject',f=>{f.attestations[3].subject_id='staff-b';f.tables.communications.rows[2]={...f.tables.communications.rows[2],person_name:'Other worker'}},'review_required'],
 ['foreign attestation',f=>{f.attestations[1].tenant_id='foreign'},'unavailable'],
 ['legacy recipient unresolved',f=>{f.tables.communications.rows.push(row('email-a',{entry_kind:'Email',recipient_emails:['synthetic@example.invalid']}))},'review_required']
];
for(const [label,alter,state] of variants)Deno.test('linkage candidate quarantines '+label,()=>{
 const f=fixture();alter(f);const r=reconcileEmployeeLinkage(f);assertEquals(r.state,state);
 if(r.writeAuthorized!==undefined)assertEquals(r.writeAuthorized,false);
});

Deno.test('independently attested progress note without optional account has no source-note or write authorization',()=>{
 const input=fixture();delete input.tables.goalNotes.rows[0].participant_user_id;
 const result=reconcileEmployeeLinkage(input);assertEquals(result.state,'candidate_snapshot_checked');
 const note=result.candidates?.find(x=>x.record_id==='progress-a');
 assertEquals(note?.goal_id,'goal-a');assertEquals(Object.hasOwn(note??{},'source_note_id'),false);assertEquals(result.writeAuthorized,false);
});

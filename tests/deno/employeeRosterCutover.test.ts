import { assertEquals } from 'jsr:@std/assert@1';
import { inspectRosterCutover } from '../../base44/shared/employeeRosterCutover.ts';
const tenant='tenant-a',today='2026-12-23';
const row=(id:string,rest:Record<string,unknown>)=>({id,tenant_id:tenant,...rest});
const a=row('account-a',{role:'Employee',account_status:'Active',access_approved:true,personal_staff_profile_id:'staff-a',email:'worker@example.test'});
const m=row('member-a',{user_id:a.id,membership_role:'Employee',status:'Active',user_email:a.email,starts_on:'2026-01-01'});
const s=row('staff-a',{email:a.email,full_name:'Synthetic Worker',status:'Active'});
const p=row('person-a',{full_name:'Synthetic Participant',admin_approved:true,status:'Active'});
const sh=row('shift-a',{staff_profile_id:s.id,participant_id:p.id,employee_name:s.full_name,participant_name:p.full_name,date:today,status:'Scheduled'});
const table=(rows:any[])=>({complete:true,rows});
const tables={accounts:table([a]),memberships:table([m]),staff:table([s]),participants:table([p]),shifts:table([sh])};
const inspect=(override:any={})=>inspectRosterCutover({tenant,today,tables:{...tables,...override}});
Deno.test('cutover snapshot checks exact links and never emits names, email, shifts notes or writes',()=>{
  const out=inspect({staff:table([s,{...s,id:'other-staff',email:'another@example.test'}])});
  assertEquals(out.state,'snapshot_links_checked'); if(out.state==='unavailable')return;
  assertEquals(out.writesPerformed,0);assertEquals(out.scanned.linkedShifts,1);
  assertEquals(JSON.stringify(out).includes('Synthetic'),false);assertEquals(JSON.stringify(out).includes('@example.test'),false);
});
Deno.test('cutover flags unlinked and contradictory legacy shifts, despite matching names',()=>{
  const out=inspect({shifts:table([{...sh,staff_profile_id:null},{...sh,id:'shift-b',participant_id:'missing'},{...sh,id:'shift-c',participant_name:'Different'}])});
  assertEquals(out.state,'review_required');if(out.state==='unavailable')return;
  assertEquals(out.counts.stable_assignment_missing,1);assertEquals(out.counts.linked_record_missing,1);assertEquals(out.counts.display_label_conflict,1);
});
Deno.test('cutover rejects incomplete, foreign, conflicting and repeated inventory before producing any report',()=>{
  for(const staff of [{complete:false,rows:[s]},table([s,s]),table([{...s,tenant_id:'tenant-b'}]),table([{...s,data:{tenant_id:'tenant-b'}}])]){
    assertEquals(inspect({staff}).state,'unavailable');
  }
});
Deno.test('cutover finds ambiguous employee email and expired or conflicting membership without inferring replacement',()=>{
  const duplicate=inspect({staff:table([s,{...s,id:'another'}])});
  assertEquals(duplicate.state,'review_required');if(duplicate.state!=='unavailable')assertEquals(duplicate.counts.profile_identity_conflict,1);
  for(const memberships of [table([]),table([m,{...m,id:'second'}]),table([{...m,ends_on:'2026-12-22'}]),table([{...m,membership_role:'Administration'}])]){
    const out=inspect({memberships});assertEquals(out.state,'review_required');if(out.state!=='unavailable')assertEquals(out.counts.membership_unverified,1);
  }
});

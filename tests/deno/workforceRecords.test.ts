import { assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1';
import { workforceAction, availabilityPayload, calendarDays } from '../../base44/shared/workforceRecords.ts';
import { recordPaperworkEvidence, validateDraft } from '../../base44/shared/hrPaperworkEvidence.ts';
const employee = { id:'u1', full_name:'Worker', email:'worker@example.test', role:'Employee', account_status:'Active', access_approved:true };
const hr = { id:'hr1', full_name:'Reviewer', email:'hr@example.test', role:'Human Resources Manager', account_status:'Active', access_approved:true };
const staff = { id:'s1', full_name:'Worker', email:employee.email, linked_user_id:employee.id };
const leaveData = { leave_type:'Annual', start_date:'2026-12-21', end_date:'2026-12-23', status:'Approved', decided_by:'Forged', days:99 };
function fixture() {
  const calls: any[] = [];
  const prior = { id:'l1', ...leaveData, status:'Pending', staff_profile_id:'s1', staff_name:'Worker', requester_user_id:'u1', reason:'private details' };
  const avail = { id:'a1', staff_profile_id:'s1', staff_name:'Worker', archived:false };
  const dao = {
    StaffProfile: { filter: async () => ({ items:[staff] }), get: async (id: string) => id === 's1' ? staff : null },
    LeaveRequest: { create: async (data: any) => { calls.push(['leave',data]); return { id:'l2', ...data }; }, get: async () => prior, filter: async () => ({items:[prior]}), update: async (id: string,data: any) => { calls.push(['decision',data]); return { id, ...data }; } },
    StaffAvailability: { create: async (data: any) => { calls.push(['availability', data]); return {id:'a2',...data}; }, get: async () => avail, update: async (id:string,data:any) => { calls.push(['archive',data]); return {id,...data}; }, filter: async () => ({items:[avail]}) },
    EmployeeEmploymentContract: { get: async () => ({ id:'c1', staff_profile_id:'s1', contract_status:'Draft' }), update: async (id:string,data:any) => { calls.push(['paperwork',data]); return { id,...data }; } },
    EmployeeDocument: { get: async (id:string) => ({ id, employee_id: id === 'foreign' ? 's2' : 's1', document_type:'Contract', status:'Current', file_uri:'private-fixture' }) },
  };
  return { dao,calls };
}
Deno.test('leave dates count inclusive calendar days, not a paid entitlement', () => {
  assertEquals(calendarDays('2026-12-21','2026-12-23'),3);
  assertThrows(() => calendarDays('2026-02-30','2026-03-01'));
  assertThrows(() => calendarDays('2026-12-23','2026-12-21'));
});
Deno.test('employee may only request own linked leave, forged status and days ignored', async () => {
  const f = fixture();
  const {record} = await workforceAction(f.dao, employee,{ action:'createLeave',data:leaveData });
  assertEquals(record.staff_profile_id,'s1'); assertEquals(record.status,'Pending'); assertEquals(record.days,3); assertEquals(record.decided_by,undefined);
  await assertRejects(() => workforceAction(f.dao,employee,{ action:'createLeave',staff_profile_id:'s2',data:leaveData }),Error,'Only your linked');
  assertEquals(f.calls.length,1);
});
Deno.test('suspended caller, worker self-approval and unlinked leave cannot decide', async () => {
  const f = fixture();
  await assertRejects(() => workforceAction(f.dao,{...employee,account_status:'Suspended'},{action:'createLeave',data:leaveData}),Error,'Approved staff');
  await assertRejects(() => workforceAction(f.dao,employee,{action:'decideLeave',id:'l1',data:{status:'Approved'}}),Error,'reviewer required');
  await assertRejects(() => workforceAction(f.dao,{...hr,id:'u1'},{action:'decideLeave',id:'l1',data:{status:'Approved'}}),Error,'different authorised');
  assertEquals(f.calls.length,0);
  const result = await workforceAction(f.dao,hr,{action:'decideLeave',id:'l1',data:{status:'Approved'}});
  assertEquals(result.record.decided_by_user_id,hr.id);
});
Deno.test('roster planner receives no sensitive leave reason or leave category', async () => {
  const f = fixture();
  const {items} = await workforceAction(f.dao,{...hr,role:'Rostering Coordinator'},{action:'listLeave'});
  assertEquals(items[0].reason,undefined); assertEquals(items[0].leave_type,'Leave');
});
Deno.test('availability partial, missing and overnight inputs rejected; own linked record can be archived', async () => {
  const f = fixture();
  assertThrows(() => availabilityPayload({type:'Available',date:'2026-12-21',all_day:false,start_time:'22:00',end_time:'06:00'}));
  assertThrows(() => availabilityPayload({type:'Available',date:'2026-12-21',all_day:false,start_time:'10:00'}));
  const result=await workforceAction(f.dao,employee,{action:'createAvailability',data:{type:'Unavailable',date:'2026-12-21',all_day:true,start_time:'10:00'}});
  assertEquals(result.record.start_time,undefined);
  const removed=await workforceAction(f.dao,employee,{action:'archiveAvailability',id:'a1'});
  assertEquals(removed.record.archived,true);
  f.dao.StaffAvailability.get=async () => ({id:'a1',staff_profile_id:'s2',staff_name:'Other',archived:false});
  await assertRejects(() => workforceAction(f.dao,employee,{action:'archiveAvailability',id:'a1'}),Error,'Only your own');
});
Deno.test('paperwork review needs independent reviewer, exact employee private source, actual signature dates', async () => {
  const f=fixture(), data={confirmed:true,source_employee_document_id:'document1',employee_signed_date:'2026-12-19',employer_signed_date:'2026-12-20'};
  await assertRejects(() => recordPaperworkEvidence(f.dao,employee,'contract','c1',data,'2026-12-21'));
  await assertRejects(() => recordPaperworkEvidence(f.dao,hr,'contract','c1',{...data,source_employee_document_id:'foreign'},'2026-12-21'));
  await assertRejects(() => recordPaperworkEvidence(f.dao,hr,'contract','c1',{...data,employee_signed_date:'2026-12-22'},'2026-12-21'));
  assertEquals(f.calls.length,0);
  const record=await recordPaperworkEvidence(f.dao,hr,'contract','c1',data,'2026-12-21');
  assertEquals(record.contract_status,'Signed'); assertEquals(record.source_employee_document_id,'document1'); assertEquals(record.signature,undefined);
  assertThrows(() => validateDraft('contract',{staff_profile_id:'s1',position_title:'Support',employment_type:'Fixed Term',commencement_date:'2026-12-21'}));
});

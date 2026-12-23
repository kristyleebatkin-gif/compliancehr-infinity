import { assertEquals } from 'jsr:@std/assert@1';
import { calendarDate, localReviewDate, addReviewMonths, assessReviewCycle, planEmployeeReviewFollowUp, reviewDeliveryState } from '../../base44/shared/reviewCycleSafety.ts';

Deno.test('review cycle requires valid real dates and rejects normalized invalid dates', () => {
  for (const date of ['2026-02-29', '2026-04-31', '2026-2-01', '2026-01-01T00:00:00Z', '', null, 20260101]) assertEquals(calendarDate(date), null);
  assertEquals(calendarDate('2024-02-29'), '2024-02-29');
});
Deno.test('calendar month anniversaries clamp end of month and leap year, not fixed-day windows', () => {
  assertEquals(addReviewMonths('2024-02-29', 12), '2025-02-28');
  assertEquals(addReviewMonths('2026-01-31', 3), '2026-04-30');
  assertEquals(addReviewMonths('2026-08-31', 6), '2027-02-28');
  assertEquals(addReviewMonths('2026-12-31', 3), '2027-03-31');
  assertEquals(addReviewMonths('9999-12-31', 3), null);
});
Deno.test('Brisbane date changes at local midnight; invalid zone and clock refused', () => {
  assertEquals(localReviewDate(new Date('2026-12-22T13:59:59.999Z')), '2026-12-22');
  assertEquals(localReviewDate(new Date('2026-12-22T14:00:00.000Z')), '2026-12-23');
  assertEquals(localReviewDate(new Date(NaN)), null);
  assertEquals(localReviewDate(new Date(), 'invalid/zone'), null);
});
Deno.test('four owner-requested review cycles use the verified completion date', () => {
  for (const [family, due] of [['employee_file','2027-01-31'], ['participant_file','2026-04-30'], ['whs_site','2026-07-31'], ['business_quarterly','2026-04-30']] as const) {
    const r = assessReviewCycle({family, completedDate:'2026-01-31', completionVerified:true, today:'2026-02-01', warningDays:30});
    assertEquals(r.state, 'current'); if (r.state !== 'unknown') assertEquals(r.due, due);
  }
});
Deno.test('review status in calendar days distinguishes exact boundaries and unknown', () => {
  const input = {family:'participant_file' as const, completedDate:'2026-01-31', completionVerified:true, warningDays:10};
  for(const [today,state] of [['2026-04-19','current'],['2026-04-20','due_soon'],['2026-04-30','due_today'],['2026-05-01','overdue']]) {
    assertEquals(assessReviewCycle({...input,today}).state,state);
  }
  for(const bad of [{completionVerified:false},{completedDate:'2026-02-31'},{completedDate:'2027-01-01'},{warningDays:-1},{family:'unknown' as any}]) {
    assertEquals(assessReviewCycle({...input,today:'2026-04-30',...bad}).state,'unknown');
  }
});
const input = {
  tenant:'tenant-a', review:{id:'review-1',tenant_id:'tenant-a',staff_id:'staff-1',status:'Completed',review_date:'2026-01-31',review_type:'Annual Review'},
  owner:{id:'owner-1',tenant_id:'tenant-a',email:'owner@example.test',approved:true,active:true,authorisedForReview:true},
  verifiedStaffId:'staff-1',verifiedCompletionDate:'2026-01-31',authorisedCadenceMonths:12,
  linkedTasks:[] as any[],linkedTasksComplete:true,today:'2026-12-23',
};
Deno.test('performance followup plans a generic task from completion, not execution date or guessed names', () => {
  const plan = planEmployeeReviewFollowUp(input);
  assertEquals(plan.action,'prepare_task');
  if(plan.action==='prepare_task') {
    assertEquals(plan.nextReviewDate,'2027-01-31');
    assertEquals(plan.task.linked_entity_id,'review-1'); assertEquals(plan.task.assigned_email,'owner@example.test');
    assertEquals(plan.task.tenant_id,'tenant-a'); assertEquals(plan.task.status,'Open');
  }
});
Deno.test('performance followup rejects mismatched staff or tenant, revoked owner, unverifiable date and uncertain task read', () => {
  for(const bad of [
    {verifiedStaffId:'same-name-other-id'}, {verifiedCompletionDate:'2026-02-01'}, {linkedTasksComplete:false},
    {owner:{...input.owner,active:false}}, {owner:{...input.owner,tenant_id:'tenant-b'}},
    {owner:{...input.owner,authorisedForReview:false}}, {review:{...input.review,tenant_id:'tenant-b'}},
    {review:{...input.review,status:'Scheduled'}}, {authorisedCadenceMonths:0},
  ]) assertEquals(planEmployeeReviewFollowUp({...input,...bad}).action,'blocked');
});
const linked = {id:'task-1',tenant_id:'tenant-a',linked_entity_type:'PerformanceReview',linked_entity_id:'review-1',task_type:'Review Reminder',due_date:'2027-01-31',assigned_email:'owner@example.test',status:'Open'};
Deno.test('performance retry reuses exact task and recovers a date-only partial state', () => {
  assertEquals(planEmployeeReviewFollowUp({...input,linkedTasks:[linked]}),{action:'reuse_linked_task',taskId:'task-1',nextReviewDate:'2027-01-31',dateAlreadyRecorded:false});
  const partial=planEmployeeReviewFollowUp({...input,review:{...input.review,next_review_date:'2027-01-31'}});
  assertEquals(partial.action,'prepare_task'); if(partial.action==='prepare_task') assertEquals(partial.dateAlreadyRecorded,true);
});
Deno.test('performance duplicate and contradictory links or dates are blocked, not overwritten', () => {
  for(const tasks of [[linked,{...linked,id:'task-2'}],[{...linked,tenant_id:'tenant-b'}],[{...linked,linked_entity_id:'review-other'}],[{...linked,assigned_email:'other@example.test'}],[{...linked,archived:true}],[{...linked,status:'Completed'}]]) {
    assertEquals(planEmployeeReviewFollowUp({...input,linkedTasks:tasks}).action,'blocked');
  }
  assertEquals(planEmployeeReviewFollowUp({...input,review:{...input.review,next_review_date:'2027-02-01'}}).action,'blocked');
});
const receipt={tenantId:'tenant-a',channel:'email' as const,recipientId:'manager-a',receiptId:'r-1',correlationKey:'cycle-1',state:'delivered' as const,independentlyVerified:true};
const delivery={tenantId:'tenant-a',channel:'email' as const,recipientIds:['manager-a'],receiptReadComplete:true,receipts:[receipt],correlationKey:'cycle-1'};
Deno.test('review delivery only confirmed after complete independently verified same-channel receipt for each recipient', () => {
  assertEquals(reviewDeliveryState(delivery),'confirmed_delivery');
  for(const state of ['queued','accepted','failed','unknown'] as const) assertEquals(reviewDeliveryState({...delivery,receipts:[{...receipt,state}]}),'unverified');
  assertEquals(reviewDeliveryState({...delivery,recipientIds:['manager-a','manager-b']}),'unverified');
  assertEquals(reviewDeliveryState({...delivery,recipientIds:[],receipts:[]}),'unverified');
  assertEquals(reviewDeliveryState({...delivery,receiptReadComplete:false}),'unverified');
  for(const bad of [{tenantId:'tenant-b'},{channel:'in_app' as const},{correlationKey:'cycle-2'},{independentlyVerified:false},{receiptId:''}]) {
    assertEquals(reviewDeliveryState({...delivery,receipts:[{...receipt,...bad}]}),'unverified');
  }
  assertEquals(reviewDeliveryState({...delivery,receipts:[receipt,receipt]}),'unverified');
});

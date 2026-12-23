import { assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1';
import { readCalendarTaskPages, readCalendarEventPages, planCalendarReconciliation, previewCalendarReconciliation } from '../../base44/shared/calendarReconciliationSafety.ts';
const tenant='tenant-a';
const binding={tenantId:tenant,calendarId:'calendar-a@example.test',independentlyVerified:true,dedicatedToTenant:true};
const task={id:'task-a',tenant_id:tenant,status:'Open',due_date:'2026-12-31',title:'Sensitive title',important_info:'Sensitive narrative',assigned_to:'Sensitive staff'};
const tags={private:{app:'compliancehr-tasks',version:'2',tenant_id:tenant,task_id:task.id}};
const event={id:'event-a',etag:'revision-1',summary:'ComplianceHR task deadline',description:'Sign in to ComplianceHR to review your authorised tasks.',start:{date:'2026-12-31'},end:{date:'2027-01-01'},extendedProperties:tags};
Deno.test('paged task read requests exact business and follows all cursors, not first page only', async () => {
  const result=await readCalendarTaskPages(tenant,async(q,o)=>{
    assertEquals(q,{tenant_id:tenant}); assertEquals(o.limit,100);
    return o.cursor?{items:[{...task,id:'task-b'}],has_more:false}:{items:[task],has_more:true,next_cursor:'page-two'};
  });
  assertEquals(result.map(t=>t.id),['task-a','task-b']);
});
Deno.test('missing, incomplete, duplicate or foreign task pages never become a successful empty plan',async()=>{
  for(const result of [null,[],{items:[]},{items:[],has_more:true},{items:[task],has_more:false,next_cursor:'next'},{items:[task,task],has_more:false},{items:[{...task,tenant_id:'tenant-b'}],has_more:false}]) {
    await assertRejects(()=>readCalendarTaskPages(tenant,async()=>result));
  }
  await assertRejects(()=>readCalendarTaskPages(tenant,async()=>({items:[task],has_more:true,next_cursor:'repeat'})));
});
Deno.test('calendar binding must be independently verified dedicated explicit calendar, before provider read',async()=>{
  let calls=0;
  for(const bad of [{...binding,calendarId:'primary'},{...binding,tenantId:'tenant-b'},{...binding,independentlyVerified:false},{...binding,dedicatedToTenant:false}]) {
    await assertRejects(()=>readCalendarEventPages(tenant,bad,async()=>{calls++;return {items:[]};}));
  }
  assertEquals(calls,0);
});
Deno.test('provider page reader follows tokens and rejects malformed or repeated tokens and IDs',async()=>{
  const result=await readCalendarEventPages(tenant,binding,async(id,token)=>{
    assertEquals(id,binding.calendarId);
    return token?{items:[{...event,id:'event-b'}]}:{items:[event],nextPageToken:'page-two'};
  });
  assertEquals(result.map(e=>e.id),['event-a','event-b']);
  for(const bad of [{},{items:[event,event]},{items:[event],nextPageToken:3}]) await assertRejects(()=>readCalendarEventPages(tenant,binding,async()=>bad));
  await assertRejects(()=>readCalendarEventPages(tenant,binding,async()=>({items:[],nextPageToken:'repeat'})));
});
Deno.test('calendar candidate dry-run contains no sensitive task title, assignee or narrative and end date is exclusive',()=>{
  const plan=planCalendarReconciliation(tenant,binding,[task],[],true);
  assertEquals(plan.mode,'dry_run'); assertEquals(plan.writesPerformed,0);
  assertEquals(plan.operations,[{action:'create',taskId:'task-a',body:{summary:'ComplianceHR task deadline',description:'Sign in to ComplianceHR to review your authorised tasks.',start:{date:'2026-12-31'},end:{date:'2027-01-01'},extendedProperties:tags}}]);
});
Deno.test('calendar reconciliation refuses incomplete inputs, foreign tasks and foreign ownership in dedicated destination',()=>{
  assertThrows(()=>planCalendarReconciliation(tenant,binding,[task],[],false));
  assertThrows(()=>planCalendarReconciliation(tenant,binding,[{...task,tenant_id:'tenant-b'}],[],true));
  assertThrows(()=>planCalendarReconciliation(tenant,binding,[task],[{...event,extendedProperties:{private:{...tags.private,tenant_id:'tenant-b'}}}],true));
});
Deno.test('calendar stale, terminal, malformed and legacy ownership cases never produce delete or duplicate create',()=>{
  const legacy={...event,extendedProperties:{private:{app:'compliancehr-tasks',task_id:'task-a'}}};
  for(const plan of [
    planCalendarReconciliation(tenant,binding,[task],[legacy],true),
    planCalendarReconciliation(tenant,binding,[],[event],true),
    planCalendarReconciliation(tenant,binding,[{...task,status:'Completed'}],[event],true),
    planCalendarReconciliation(tenant,binding,[{...task,due_date:'2026-02-31'}],[event],true),
    planCalendarReconciliation(tenant,binding,[task],[event,{...event,id:'duplicate-event'}],true),
  ]) {
    assertEquals(plan.writesPerformed,0); assertEquals(plan.operations.every(o=>o.action==='manual_review'),true);
  }
});
Deno.test('calendar update candidates require verified ownership, revision and all-day event without attendees',()=>{
  assertEquals(planCalendarReconciliation(tenant,binding,[task],[event],true).operations,[{action:'unchanged',taskId:'task-a'}]);
  const changed=planCalendarReconciliation(tenant,binding,[{...task,due_date:'2027-01-01'}],[event],true).operations[0];
  assertEquals(changed.action,'update'); assertEquals(changed.etag,'revision-1');
  for(const bad of [{...event,etag:undefined},{...event,status:'cancelled'},{...event,attendees:[{email:'any@example.test'}]},{...event,start:{dateTime:'2026-12-31T00:00:00Z'}}]) {
    assertEquals(planCalendarReconciliation(tenant,binding,[task],[bad],true).operations[0].action,'manual_review');
  }
});

Deno.test('unlinked legacy calendar events block all candidate changes until reconciled',()=>{
  const legacy={...event,extendedProperties:{private:{app:'compliancehr-tasks'}}};
  const result=planCalendarReconciliation(tenant,binding,[task,{...task,id:'task-b'}],[legacy],true);
  assertEquals(result.operations.every(o=>o.action==='manual_review'),true);
});
Deno.test('calendar preview aborts before connector read if binding or task completeness fails',async()=>{
  let taskReads=0, providerReads=0;
  const input={tenant,binding,filterTasks:async()=>{taskReads++; return {items:[task],has_more:true};},
    fetchCalendarPage:async()=>{providerReads++; return {items:[]};}};
  await assertRejects(()=>previewCalendarReconciliation({...input,binding:{...binding,tenantId:'other'}}));
  assertEquals(taskReads,0); assertEquals(providerReads,0);
  await assertRejects(()=>previewCalendarReconciliation(input));
  assertEquals(taskReads,1); assertEquals(providerReads,0);
  const complete=await previewCalendarReconciliation({...input,filterTasks:async()=>({items:[task],has_more:false})});
  assertEquals(providerReads,1); assertEquals(complete.writesPerformed,0); assertEquals(complete.operations[0].action,'create');
});

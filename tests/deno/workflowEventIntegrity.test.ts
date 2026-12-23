import {assertEquals,assertRejects,assertThrows} from 'jsr:@std/assert';
import {appendWorkflowEvent,readVerifiedWorkflowHistory,assertWorkflowHistoryReady} from '../../base44/shared/workflowEvents.ts';
import {launchPublishedWorkflow} from '../../base44/shared/workflowLauncher.ts';
import {normaliseNodes,contentHash} from '../../base44/shared/workflowEngine.ts';
const tenant='sandbox-tenant';
const initial={id:'run',tenant_id:tenant,definition_id:'def',definition_version:1,state:'Running',current_node_id:'task'};
const payload={instance_id:'run',definition_id:'def',definition_version:1,event_type:'Started',node_id:'start',actor_id:'actor',command_key:'key'};
const opened={...payload,event_type:'StepOpened',node_id:'task',command_key:''};
function mock(){
 const records:any={WorkflowInstance:[{...initial}],WorkflowEvent:[],WorkflowVersion:[],WorkflowDefinition:[]};
 let mode='normal',writes=0;
 const dao=new Proxy({}, {get(_,name:string){return {
  get:async(id:string)=>records[name].find((r:any)=>r.id===id),
  filter:async(q:any,_sort:any,limit:number,offset:number)=>{
   if(mode==='read-fail'&&name==='WorkflowEvent')throw Error('read failed');
   if(mode==='wrong-scope'&&name==='WorkflowEvent')return records[name];
   return records[name].filter((r:any)=>Object.entries(q).every(([k,v])=>r[k]===v)).slice(offset,offset+limit);
  },
  create:async(row:any)=>{
   writes++;
   const saved={...row,id:'r'+writes};
   if(mode==='no-persist')return saved;
   records[name].push(saved);
   if(mode==='lost')throw Error('response lost');
   if(mode==='wrong-receipt')return {...saved,sequence:77};
   if(mode==='duplicate')records[name].push({...saved,id:'duplicate'});
   return saved;
  }
 };}});
 return {records,dao,mode:(m:string)=>mode=m,writes:()=>writes};
}
Deno.test('workflow events use verified contiguous sequence and persisted receipt not count',async()=>{
 const f=mock();
 assertEquals((await appendWorkflowEvent(f.dao,f.dao,payload)).sequence,1);
 assertEquals((await appendWorkflowEvent(f.dao,f.dao,opened)).sequence,2);
 const history=await readVerifiedWorkflowHistory(f.dao,initial);
 assertWorkflowHistoryReady(initial,history);
 assertEquals(history.map(e=>e.sequence),[1,2]);
 assertEquals(history.map(e=>e.tenant_id),[tenant,tenant]);
});
Deno.test('workflow malformed sequences, duplicate start and foreign history never append',async()=>{
 for(const mutation of [{sequence:0},{sequence:2},{sequence:'1'},{definition_version:2},{tenant_id:'foreign'},{event_type:'StepOpened'}]){
  const f=mock();await appendWorkflowEvent(f.dao,f.dao,payload);
  Object.assign(f.records.WorkflowEvent[0],mutation);f.mode('wrong-scope');
  await assertRejects(()=>appendWorkflowEvent(f.dao,f.dao,opened),Error);
  assertEquals(f.writes(),1);
 }
});
Deno.test('workflow lost, contradictory, missing and duplicate event receipts are unconfirmed',async()=>{
 for(const mode of ['lost','no-persist','wrong-receipt','duplicate','read-fail']){
  const f=mock();f.mode(mode);
  await assertRejects(()=>appendWorkflowEvent(f.dao,f.dao,payload),Error);
  assertEquals(f.writes(),mode==='read-fail'?0:1);
  if(mode==='lost'){f.mode('normal');await assertRejects(()=>appendWorkflowEvent(f.dao,f.dao,payload),Error);assertEquals(f.writes(),1);}
 }
});
Deno.test('partial or contradictory workflow instance state is not ready',async()=>{
 const f=mock();await appendWorkflowEvent(f.dao,f.dao,payload);
 assertThrows(()=>assertWorkflowHistoryReady(initial,f.records.WorkflowEvent),Error);
 await appendWorkflowEvent(f.dao,f.dao,opened);
 for(const instance of [{...initial,current_node_id:'wrong'},{...initial,state:'Completed',current_node_id:''},{...initial,state:'Escalated'}])assertThrows(()=>assertWorkflowHistoryReady(instance,f.records.WorkflowEvent),Error);
 await appendWorkflowEvent(f.dao,f.dao,{...opened,event_type:'StepCompleted',command_key:'next'});
 assertThrows(()=>assertWorkflowHistoryReady(initial,f.records.WorkflowEvent),Error);
});
async function launcherFixture(){
 const f=mock();f.records.WorkflowInstance=[];
 const nodes=normaliseNodes([{id:'s',type:'START',label:'Start',next:'task'},{id:'task',type:'TASK',label:'Task',role:'Compliance Manager',next:'end'},{id:'end',type:'END',label:'End'}]);
 const hash=await contentHash(nodes);
 const version={id:'pinned',tenant_id:tenant,definition_id:'def',version:1,content_hash:hash,nodes_json:JSON.stringify(nodes)};
 f.records.WorkflowVersion=[{...version,id:'orphan',version:2},version];
 f.records.WorkflowDefinition=[{id:'def',tenant_id:tenant,state:'Published',version:1,published_version_id:'pinned',content_hash:hash,code:'TEST',name:'Test',workflow_type:'Compliance Assessment',domain:'Compliance',sla_hours:24}];
 const input={read:f.dao,write:f.dao,definitionId:'def',commandKey:'unique',contextLabel:'test',actorName:'Actor',actorId:'actor',actorRole:'Compliance Manager'};
 return {...f,input};
}
Deno.test('launcher uses exact published pointer, checks persisted history, and replays only identical command',async()=>{
 const f=await launcherFixture();
 const created=await launchPublishedWorkflow(f.input);
 assertEquals(created.instance.version_id,'pinned');
 assertEquals(created.deduplicated,false);
 assertEquals(f.records.WorkflowEvent.map((e:any)=>e.event_type),['Started','StepOpened']);
 assertEquals((await launchPublishedWorkflow(f.input)).deduplicated,true);
 await assertRejects(()=>launchPublishedWorkflow({...f.input,contextLabel:'wrong'}),Error);
 await assertRejects(()=>launchPublishedWorkflow({...f.input,actorId:'other'}),Error);
 assertEquals(f.records.WorkflowInstance.length,1);
});
Deno.test('launcher refuses missing pin, ambiguous runs and incomplete start',async()=>{
 const f=await launcherFixture();
 f.records.WorkflowDefinition[0].published_version_id='missing';
 await assertRejects(()=>launchPublishedWorkflow(f.input),Error);
 assertEquals(f.writes(),0);
 f.records.WorkflowDefinition[0].published_version_id='pinned';
 await launchPublishedWorkflow(f.input);
 const event=f.records.WorkflowEvent.pop();
 await assertRejects(()=>launchPublishedWorkflow(f.input),Error);
 f.records.WorkflowEvent.push(event);
 f.records.WorkflowInstance.push({...f.records.WorkflowInstance[0],id:'duplicate'});
 await assertRejects(()=>launchPublishedWorkflow(f.input),Error);
 assertEquals(f.writes(),3);
});
Deno.test('structurally invalid next event is blocked before writing; valid escalation tracks current step',async()=>{
 const f=mock();
 await appendWorkflowEvent(f.dao,f.dao,payload);
 await appendWorkflowEvent(f.dao,f.dao,opened);
 await assertRejects(()=>appendWorkflowEvent(f.dao,f.dao,{...opened,event_type:'StepOpened',node_id:'another'}),Error);
 assertEquals(f.writes(),2);
 const escalation=await appendWorkflowEvent(f.dao,f.dao,{...opened,event_type:'Escalated',actor_name:'Actor',note:'Synthetic reason',command_key:'escalation'});
 const escalated={...initial,state:'Escalated',escalated_at:escalation.occurred_at,last_action_by:'Actor',escalation_reason:'Synthetic reason'};
 assertWorkflowHistoryReady(escalated,await readVerifiedWorkflowHistory(f.dao,escalated));
 assertThrows(()=>assertWorkflowHistoryReady({...escalated,escalation_reason:'Different reason'},f.records.WorkflowEvent),Error);
 await assertRejects(()=>appendWorkflowEvent(f.dao,f.dao,{...opened,event_type:'StepCompleted',command_key:'escalation'}),Error);
 assertEquals(f.writes(),3);
});

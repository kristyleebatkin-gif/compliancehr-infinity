/** Server-side, bounded audit history checks. No claim of an atomic cross-record transaction. */
import { readWorkflowRecords } from './workflowSafety.ts';

const kinds = new Set(['Started','StepOpened','StepCompleted','StepRejected','ApprovalRecorded','EvidenceVerified','EvidenceRecorded','Escalated','Completed','Cancelled']);
const nonempty = (value:unknown) => typeof value==='string'&&value.trim().length>0;
function integrity(message:string):never {
  throw Object.assign(new Error(message),{status:409});
}
const needsReview='Workflow audit history is incomplete or inconsistent. Do not retry the action until an administrator reconciles it.';
export async function readVerifiedWorkflowHistory(read:any, instance:any):Promise<any[]> {
  if(!nonempty(instance?.id)||!nonempty(instance.tenant_id)||!nonempty(instance.definition_id)||!Number.isSafeInteger(instance.definition_version)||instance.definition_version<1)integrity(needsReview);
  let rows:any[];
  try{rows=await readWorkflowRecords(read.WorkflowEvent,{tenant_id:instance.tenant_id,instance_id:instance.id},{sort:'sequence'});}
  catch{integrity('Workflow audit history could not be read completely. Refresh or ask an administrator to review it.');}
  rows.sort((a,b)=>a.sequence-b.sequence);
  if(rows.some((row,i)=>row.tenant_id!==instance.tenant_id||row.instance_id!==instance.id||row.definition_id!==instance.definition_id||row.definition_version!==instance.definition_version||!Number.isSafeInteger(row.sequence)||row.sequence!==i+1||!kinds.has(row.event_type)||(i===0?row.event_type!=='Started':row.event_type==='Started')||!nonempty(row.occurred_at)||!Number.isFinite(Date.parse(row.occurred_at))||!nonempty(row.node_id)))integrity(needsReview);
  validateWorkflowEventOrder(rows);
  return rows;
}
function validateWorkflowEventOrder(rows:any[]){
  const keys=new Set<string>();
  let current='';
  for(let i=0;i<rows.length;i++){
    const row=rows[i],previous=rows[i-1]?.event_type;
    if(row.command_key){
      if(typeof row.command_key!=='string'||keys.has(row.command_key))integrity(needsReview);
      keys.add(row.command_key);
    }
    if(!i)continue;
    if(previous==='Completed'||previous==='Cancelled')integrity(needsReview);
    const open=previous==='StepOpened'||previous==='Escalated';
    const progressed=['StepCompleted','StepRejected','ApprovalRecorded','EvidenceRecorded','EvidenceVerified'].includes(previous);
    if(row.event_type==='StepOpened'||row.event_type==='Completed'){
      if(previous!=='Started'&&!progressed)integrity(needsReview);
      current=row.node_id;
    }else if(!open||row.node_id!==current)integrity(needsReview);
  }
}
export function assertWorkflowHistoryReady(instance:any,history:any[]) {
  const last=history.at(-1);
  if(history.length<2||!last)integrity(needsReview);
  if(instance.state==='Completed'){
    if(last.event_type!=='Completed'||instance.current_node_id)integrity(needsReview);
  }else if(instance.state==='Cancelled'){
    if(last.event_type!=='Cancelled'||instance.current_node_id)integrity(needsReview);
  }else if(instance.state==='Running'||instance.state==='Escalated'){
    if(last.event_type!==(instance.state==='Running'?'StepOpened':'Escalated')||last.node_id!==instance.current_node_id)integrity(needsReview);
    if(instance.state==='Escalated'&&(last.note!==instance.escalation_reason||last.actor_name!==instance.last_action_by||!Number.isFinite(Date.parse(instance.escalated_at))||Date.parse(last.occurred_at)<Date.parse(instance.escalated_at)))integrity(needsReview);
  }else integrity(needsReview);
}
export async function appendWorkflowEvent(read:any,write:any,payload:Record<string,unknown>) {
  if(!nonempty(payload.instance_id))integrity(needsReview);
  const instance=await read.WorkflowInstance.get(payload.instance_id);
  if(instance?.id!==payload.instance_id||instance.definition_id!==payload.definition_id||instance.definition_version!==payload.definition_version||(payload.tenant_id!==undefined&&payload.tenant_id!==instance.tenant_id))integrity(needsReview);
  const before=await readVerifiedWorkflowHistory(read,instance);
  if(!kinds.has(String(payload.event_type))||(before.length===0?payload.event_type!=='Started':payload.event_type==='Started')||['Completed','Cancelled'].includes(before.at(-1)?.event_type)||!nonempty(payload.node_id))integrity(needsReview);
  if(payload.command_key&&before.some(e=>e.command_key===payload.command_key))integrity(needsReview);
  const expected={...payload,tenant_id:instance.tenant_id,sequence:before.length+1,occurred_at:new Date().toISOString()};
  validateWorkflowEventOrder([...before,expected]);
  const matches=(r:any)=>nonempty(r?.id)&&Object.entries(expected).every(([key,value])=>r[key]===value);
  try{
    const saved=await write.WorkflowEvent.create(expected);
    if(!matches(saved))integrity(needsReview);
    const after=await readVerifiedWorkflowHistory(read,instance);
    if(after.length!==before.length+1||after.at(-1)?.id!==saved.id||!matches(after.at(-1))||before.some((row,i)=>Object.entries(row).some(([k,v])=>JSON.stringify(v)!==JSON.stringify(after[i]?.[k]))))integrity(needsReview);
    return saved;
  }catch{integrity('Workflow audit write is unconfirmed. It may already exist. Do not retry until an administrator reconciles the run.');}
}

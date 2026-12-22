import { approvedRecipients } from './inAppReminderSweep.ts';
import { auDate, normalizeEmail } from './personalReminders.ts';
import { hasApprovedAccess } from './roleMatrix.ts';
import { readWorkflowRecords } from './workflowSafety.ts';

// Live workflow callers and recipients must belong to the same approved business.
// Do not infer an identity from a display name or use unscoped service-role reads.
export async function scopedAlertContext(base:any, roles?:string[], now=Date.now()){
  const me=await base.auth.me().catch(()=>null),tenant=base.businessId,today=auDate(now);
  if(!tenant||!me?.id||me.account_status!=='Active'||me.access_approved!==true||!hasApprovedAccess(me)||(me.tenant_id||me.data?.tenant_id)!==tenant||(roles&&!roles.includes(me.role)))return null;
  const entities=base.asServiceRole.entities;
  const scan=async(name:string,query:any={})=>{
    const rows=await readWorkflowRecords(entities[name],{...query,tenant_id:tenant},{sort:'id'});
    if(rows.some(r=>(r.tenant_id||r.data?.tenant_id)!==tenant))throw new Error('Business scope not verified.');
    return rows;
  };
  const [accounts,members]=await Promise.all([scan('User'),scan('TenantMembership',{status:'Active'})]);
  const approved=approvedRecipients(accounts,members,tenant,today);
  if(!approved.some(a=>a.id===me.id&&normalizeEmail(a.email)===normalizeEmail(me.email)))return null;
  const notify=async(record:any)=>{
    if(!approved.some(a=>a.id===record.recipient_id&&a.email===record.recipient))throw new Error('Unverified recipient.');
    const existing=await scan('Notification',{recipient_id:record.recipient_id,linked_entity_type:record.linked_entity_type,linked_entity_id:record.linked_entity_id,action_url:record.action_url,message:record.message});
    if(existing.length)return false;
    const saved=await entities.Notification.create({...record,read:false});
    if(!saved?.id||saved.recipient_id!==record.recipient_id)throw new Error('Notification receipt unconfirmed.');
    return true;
  };
  return {me,tenant,today,entities,scan,approved,notify};
}

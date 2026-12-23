import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { readWorkflowRecords } from '../../shared/workflowSafety.ts';
import { authorizeSystemCall } from '../../shared/systemAuth.ts';
import { reminderSweep, sweepHttpStatus } from '../../shared/inAppReminderSweep.ts';

// This function no longer sends email or guesses a recipient by display name.
// Base44 controls the actual scheduler entitlement. The in-app fallback is independent.
export default perBusiness(async function(req) {
  try {
    const base44=createScopedClientFromRequest(req);
    if(!(await authorizeSystemCall(base44,undefined,['admin','Provider Administrator'])))return Response.json({error:'Unauthorized'},{status:403});
    const me=await base44.auth.me();
    const tenant=base44.businessId;
    if(!me?.id||me.account_status!=='Active'||me.access_approved!==true||(me.tenant_id||me.data?.tenant_id)!==tenant)return Response.json({error:'Approved business identity required'},{status:403});
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const membership=await readWorkflowRecords(base44.asServiceRole.entities.TenantMembership,{tenant_id:tenant,user_id:me.id,status:'Active'});
    if(!membership.some(m=>m.tenant_id===tenant&&m.user_id===me.id&&m.status==='Active'&&(!m.starts_on||m.starts_on<=today)&&(!m.ends_on||m.ends_on>=today)))return Response.json({error:'Active business membership required'},{status:403});
    const body=await req.json().catch(()=>({}));
    const result=await reminderSweep(base44,'overdue-task',body.dry_run===true);
    return Response.json(result,{status:sweepHttpStatus(result)});
  }catch{return Response.json({error:'In-app reminder sweep could not be verified. Review the workflow and recipient links.'},{status:503});}
});

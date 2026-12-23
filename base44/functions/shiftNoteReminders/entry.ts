import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { readWorkflowRecords } from '../../shared/workflowSafety.ts';
import { authorizeSystemCall } from '../../shared/systemAuth.ts';
import { reminderSweep, sweepHttpStatus } from '../../shared/inAppReminderSweep.ts';
import { auDate, exactTenantIdentity, verifiedReminderMembership } from '../../shared/personalReminders.ts';

// This function no longer sends email or guesses a recipient by display name.
// Base44 controls the actual scheduler entitlement. The in-app fallback is independent.
export default perBusiness(async function(req) {
  try {
    const base44=createScopedClientFromRequest(req);
    if(!(await authorizeSystemCall(base44,undefined,['admin','Provider Administrator'])))return Response.json({error:'Unauthorized'},{status:403});
    const me=await base44.auth.me();
    const tenant=base44.businessId;
    if(!me?.id||me.account_status!=='Active'||me.access_approved!==true||!exactTenantIdentity(me,tenant))return Response.json({error:'Approved business identity required'},{status:403});
    const today=auDate(Date.now());
    const membership=await readWorkflowRecords(base44.asServiceRole.entities.TenantMembership,{tenant_id:tenant,user_id:me.id,status:'Active'});
    if(!verifiedReminderMembership(membership,me.id,tenant,today))return Response.json({error:'Active business membership required'},{status:403});
    const body=await req.json().catch(()=>({}));
    const result=await reminderSweep(base44,'shift-note',body.dry_run===true);
    return Response.json(result,{status:sweepHttpStatus(result)});
  }catch{return Response.json({error:'In-app reminder sweep could not be verified. Review the workflow and recipient links.'},{status:503});}
});

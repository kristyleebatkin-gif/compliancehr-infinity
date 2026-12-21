import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { authorizeSystemCall } from '../../shared/systemAuth.ts';
import { reminderSweep } from '../../shared/inAppReminderSweep.ts';

// This function no longer sends email or guesses a recipient by display name.
// Base44 controls the actual scheduler entitlement. The in-app fallback is independent.
export default perBusiness(async function(req) {
  try {
    const base44=createScopedClientFromRequest(req);
    if(!(await authorizeSystemCall(base44,undefined,['admin','Provider Administrator','Management','Compliance Manager','Compliance Administrator','Team Leader','Rostering Coordinator'])))return Response.json({error:'Unauthorized'},{status:403});
    const body=await req.json().catch(()=>({}));
    const result=await reminderSweep(base44,'overdue-task',body.dry_run===true);
    return Response.json(result,{status:result.ok?200:409});
  }catch{return Response.json({error:'In-app reminder sweep could not be verified. Review the workflow and recipient links.'},{status:503});}
});

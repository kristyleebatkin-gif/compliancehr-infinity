import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { computeStaffRiskScores,RISK_ALERT_THRESHOLD,exceedsRiskThreshold } from '../../shared/staffRiskScore.ts';
import { scopedAlertContext } from '../../shared/scopedAlertContext.ts';

export default perBusiness(async function(req){
  try{
    const base=createScopedClientFromRequest(req);
    const ctx=await scopedAlertContext(base,['admin','Provider Administrator']);
    if(!ctx)return Response.json({error:'Approved business administrator required.'},{status:403});
    const body=await req.json().catch(()=>({}));
    if(body.tenant_id&&body.tenant_id!==ctx.tenant)return Response.json({error:'Business mismatch.'},{status:403});
    const rows=await computeStaffRiskScores(base.asServiceRole,ctx.tenant);
    const flagged=rows.filter(exceedsRiskThreshold);
    const admins=ctx.approved.filter(a=>['admin','Provider Administrator'].includes(a.role));
    if(body.dry_run===true)return Response.json({ok:true,dry_run:true,flagged:flagged.length,eligible:flagged.length*admins.length});
    let created=0,existing=0,failed=0;
    for(const r of flagged)for(const a of admins){
      try{
        const saved=await ctx.notify({type:'General',severity:'Warning',recipient:a.email,recipient_id:a.id,linked_entity_type:'StaffProfile',linked_entity_id:r.staff_id,
          action_url:'/staff/'+encodeURIComponent(r.staff_id),message:'Staff compliance indicators require review: '+r.name+' · '+r.risk_points+' risk points ('+r.overdue_tasks+' overdue tasks, '+r.expired_docs+' expired documents, '+r.expired_certs+' expired certificates). Based on linked records only.'});
        if(saved)created++;else existing++;
      }catch{failed++;}
    }
    return Response.json({ok:failed===0,threshold:RISK_ALERT_THRESHOLD,scored:rows.length,flagged:flagged.length,notifications_created:created,existing,failed},{status:failed?503:200});
  }catch{return Response.json({error:'Staff risk alert could not be verified.'},{status:503});}
});

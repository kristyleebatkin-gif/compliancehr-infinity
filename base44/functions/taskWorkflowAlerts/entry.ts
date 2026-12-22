import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { TASK_APPROVERS, taskEmails, taskAlertPlan } from '../../shared/taskWorkflowAlerts.ts';
import { normalizeEmail } from '../../shared/personalReminders.ts';
import { scopedAlertContext } from '../../shared/scopedAlertContext.ts';

export default perBusiness(async function(req) {
  try {
    const base44=createScopedClientFromRequest(req);
    const text=await req.text();
    if(text.length>16000)return Response.json({error:'Request too large.'},{status:400});
    const body=JSON.parse(text);
    if(!['manual','event'].includes(body.action)||typeof body.task_id!=='string'||!body.task_id||body.task_id.length>100)return Response.json({error:'Select a valid task.'},{status:400});
    const ctx=await scopedAlertContext(base44,body.action==='event'||body.dry_run?['admin','Provider Administrator']:undefined);
    if(!ctx)return Response.json({error:'Approved business access required.'},{status:403});
    if(body.tenant_id&&body.tenant_id!==ctx.tenant)return Response.json({error:'Business scope mismatch.'},{status:403});
    const task=await (body.action==='manual'?base44.entities:ctx.entities).TodoTask.get(body.task_id);
    if(!task||task.tenant_id!==ctx.tenant)return Response.json({error:'Task not found.'},{status:404});
    if(task.archived||(body.expected_status&&task.status!==body.expected_status))return Response.json({ok:true,skipped:true});
    const plan=taskAlertPlan(task,body);
    if(!plan)return Response.json({ok:true,skipped:true});
    const emails=taskEmails(task);
    const recipients=ctx.approved.filter(a=>emails.includes(normalizeEmail(a.email)));
    const missing=emails.filter(e=>!recipients.some(r=>normalizeEmail(r.email)===e)).length;
    // The role-based approval queue is shared; never guess a named reviewer or expose
    // the task title in the generic approval queue alert.
    const reviewers=plan.review?ctx.approved.filter(a=>TASK_APPROVERS.includes(a.role)&&!recipients.some(r=>r.id===a.id)&&a.id!==task.created_by_id&&normalizeEmail(a.email)!==normalizeEmail(task.created_by)): [];
    if(body.dry_run)return Response.json({ok:missing===0,dry_run:true,planned:recipients.length+reviewers.length,unmatched:missing,label:plan.label});
    let sent=0,existing=0,failed=0;
    for(const member of [...recipients,...reviewers]){
      const review=reviewers.some(r=>r.id===member.id);
      const actionUrl=(review?'/shared-to-do':'/tasks')+'?task='+encodeURIComponent(task.id)+'&notice='+encodeURIComponent(task.updated_date||task.created_date||'record')+'&kind='+encodeURIComponent(plan.label);
      const message=review?'A task is awaiting management sign-off. Review the authorized approval queue.':plan.label+': '+String(task.title||'Task').slice(0,200)+(task.due_date?' · due '+task.due_date:'')+'.';
      try{
        const created=await ctx.notify({recipient_id:member.id,recipient:member.email,linked_entity_type:'TodoTask',linked_entity_id:task.id,action_url:actionUrl,type:review?'Review Reminder':'Task Assigned',message});
        if(created)sent++;else existing++;
      }catch{failed++;}
    }
    return Response.json({ok:failed===0&&missing===0&&recipients.length>0,sent,existing,failed,unmatched:missing+(emails.length?0:1),reviewers:reviewers.length,delivery:'In-app only'},{status:failed?503:200});
  }catch{return Response.json({error:'Task alert could not be verified.'},{status:503});}
});

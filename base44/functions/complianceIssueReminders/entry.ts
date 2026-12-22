import { perBusiness,createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { scopedAlertContext } from '../../shared/scopedAlertContext.ts';
import { dateValid,normalizeEmail,EMAIL_PATTERN } from '../../shared/personalReminders.ts';

const REVIEW_ROLES=['admin','Provider Administrator','Compliance Manager'];
const ISSUE_READ_ROLES=[...REVIEW_ROLES,'Administration','Team Leader','Quality & Improvement Manager'];

export default perBusiness(async function(req){
  try{
    const base=createScopedClientFromRequest(req);
    const c=await scopedAlertContext(base,['admin','Provider Administrator']);
    if(!c)return Response.json({error:'Approved business administrator required.'},{status:403});
    const body=await req.json().catch(()=>({}));
    if(body.tenant_id&&body.tenant_id!==c.tenant)return Response.json({error:'Business mismatch.'},{status:403});
    const owners=c.approved.filter(a=>ISSUE_READ_ROLES.includes(a.role));
    if(body.action==='list_owners')return Response.json({ok:true,owners:owners.map(a=>({id:a.id,email:a.email,name:a.full_name||a.email}))});
    if(body.action==='assign_issue'){
      if(typeof body.issue_id!=='string'||typeof body.owner_id!=='string')return Response.json({error:'Select an issue and responsible account.'},{status:400});
      const issue=await base.entities.ComplianceIssue.get(body.issue_id);
      if(!issue||issue.tenant_id!==c.tenant||!['Open','In Progress'].includes(issue.status))return Response.json({error:'Open issue unavailable.'},{status:404});
      if(body.expected_owner!==String(issue.assigned_to||''))return Response.json({error:'Assignment has changed. Refresh before saving.'},{status:409});
      const owner=owners.find(a=>a.id===body.owner_id);
      if(body.owner_id&&!owner)return Response.json({error:'Selected account is not approved or cannot read compliance issues.'},{status:403});
      const linked=await c.scan('TodoTask',{linked_entity_type:'ComplianceIssue',linked_entity_id:issue.id,module:'Compliance Issues'});
      const open=linked.filter(t=>!t.archived&&!['Completed','Finalised','Cancelled'].includes(t.status));
      if(open.length>1)return Response.json({error:'Multiple open escalation tasks require management reconciliation.'},{status:409});
      if(open.length){
        const task=await c.entities.TodoTask.update(open[0].id,{assigned_to:owner?.full_name||owner?.email||'',assigned_email:owner?.email||'',responsible:owner?[owner.full_name||owner.email]:[],responsible_emails:owner?[owner.email]:[]});
        if(task?.id!==open[0].id||String(task.assigned_email||'')!==String(owner?.email||''))return Response.json({error:'Linked task update not confirmed. Review both records.'},{status:503});
      }
      const saved=await base.entities.ComplianceIssue.update(issue.id,{assigned_to:owner?.email||'',actions_log:[issue.actions_log,c.today+' | '+c.me.email+' | Assigned account changed to '+(owner?.email||'unassigned')].filter(Boolean).join('\n')});
      if(saved?.id!==issue.id||String(saved.assigned_to||'')!==String(owner?.email||''))return Response.json({error:'Issue update not confirmed. Review the issue and any linked task.'},{status:503});
      return Response.json({ok:true,linked_tasks_updated:open.length});
    }
    if(body.action&&body.action!=='sweep')return Response.json({error:'Unsupported issue operation.'},{status:400});
    const issues=(await c.scan('ComplianceIssue',{status:{$in:['Open','In Progress']},target_date:{$lt:c.today}})).filter(i=>dateValid(i.target_date)&&i.target_date<c.today);
    const managers=c.approved.filter(a=>REVIEW_ROLES.includes(a.role));
    const tasks=await c.scan('TodoTask',{module:'Compliance Issues'});
    let created=0,notifications=0,existing=0,unmatched=0,failed=0,logs=0,plannedTasks=0,plannedAlerts=0;
    for(const issue of issues){
      const email=normalizeEmail(issue.assigned_to);
      const owner=EMAIL_PATTERN.test(email)?c.approved.find(a=>normalizeEmail(a.email)===email&&ISSUE_READ_ROLES.includes(a.role)):null;
      if(!owner)unmatched++;
      const title='Follow up compliance issue '+(issue.issue_id?issue.issue_id+': ':'')+issue.title;
      const linked=tasks.find(t=>t.linked_entity_type==='ComplianceIssue'&&t.linked_entity_id===issue.id);
      const legacy=tasks.some(t=>t.title===title&&!t.linked_entity_id);
      const recipients=[...new Map([...managers,...(owner?[owner]:[])].map(a=>[a.id,a])).values()];
      plannedAlerts+=recipients.length;
      if(owner&&!linked&&!legacy)plannedTasks++;
      if(body.dry_run===true)continue;
      let taskConfirmed=Boolean(linked);
      // A legacy name is not a routing key. Preserve legacy tasks; let management
      // reconcile their owner rather than making a duplicate or assigning by guess.
      if(owner&&!linked&&!legacy){
        try{
          const saved=await c.entities.TodoTask.create({title,module:'Compliance Issues',task_type:'General',task_date:c.today,due_date:issue.target_date,status:'Pending',assigned_to:owner.full_name||owner.email,assigned_email:owner.email,responsible:[owner.full_name||owner.email],responsible_emails:[owner.email],linked_entity_type:'ComplianceIssue',linked_entity_id:issue.id,how_to_complete:'Review the linked issue in Compliance Hub and document its resolution.'});
          if(!saved?.id||saved.linked_entity_id!==issue.id)throw new Error('Task receipt unconfirmed.');
          created++;taskConfirmed=true;
        }catch{failed++;}
      }
      let notified=0;
      for(const a of recipients){
        try{
          const message='Compliance issue overdue · '+(issue.issue_id||'Recorded issue')+' · target '+issue.target_date+(owner?' · Review the compliance register.':' · Confirm the assigned account in the compliance register.');
          if(await c.notify({type:'Overdue Escalation',severity:'Warning',recipient:a.email,recipient_id:a.id,linked_entity_type:'ComplianceIssue',linked_entity_id:issue.id,action_url:'/compliance',message})){notifications++;notified++;}else{existing++;notified++;}
        }catch{failed++;}
      }
      // Record escalation only when at least one real recipient has a confirmed
      // current alert. A failed or unassigned task is not reported as completed.
      if(notified){
        const notes='Target date '+issue.target_date+' passed; in-app management review notice confirmed.';
        try{
          const found=await c.scan('StatusLog',{entity_type:'Compliance Issues',record_id:issue.id,notes});
          if(!found.length){
            const saved=await c.entities.StatusLog.create({entity_type:'Compliance Issues',record_id:issue.id,record_title:issue.title,from_status:issue.status,to_status:issue.status,changed_by:'Automated overdue review',notes});
            if(!saved?.id)throw new Error('Log receipt unconfirmed.');
            logs++;
          }
        }catch{failed++;}
      }
      if(owner&&!taskConfirmed&&!legacy)failed++;
    }
    return Response.json({ok:failed===0&&unmatched===0,dry_run:body.dry_run===true,overdue:issues.length,planned_tasks:plannedTasks,planned_alerts:plannedAlerts,tasks_created:created,notifications_created:notifications,existing,unmatched,failed,status_logs:logs},{status:failed?503:200});
  }catch{return Response.json({error:'Overdue issue review could not be verified.'},{status:503});}
});

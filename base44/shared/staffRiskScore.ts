import { auDate, dateValid, expiryDue, exactEmail, normalizeEmail, EMAIL_PATTERN } from './personalReminders.ts';
import { readWorkflowRecords } from './workflowSafety.ts';

export const RISK_ALERT_THRESHOLD=40;
const PENDING=['Pending','Pending Approval','In Progress','Open','Overdue'];
export function calculateStaffRisk(staff:any,tasks:any[],docs:any[],certs:any[],today:string,in30:string){
  const email=normalizeEmail(staff.email);
  const ownTasks=tasks.filter(t=>!t.archived&&PENDING.includes(t.status)&&dateValid(t.due_date)&&(exactEmail(t.assigned_email,email)||exactEmail(t.responsible_emails,email)));
  const overdueTasks=ownTasks.filter(t=>t.due_date<today).length;
  const ownDocs=docs.filter(d=>d.employee_id===staff.id&&expiryDue(d,today,in30));
  const ownCerts=certs.filter(c=>c.staff_id===staff.id&&expiryDue(c,today,in30));
  const expiredDocs=ownDocs.filter(d=>d.expiry_date<today).length;
  const expiredCerts=ownCerts.filter(c=>c.expiry_date<today).length;
  const soonDocs=ownDocs.length-expiredDocs,soonCerts=ownCerts.length-expiredCerts;
  const score=Math.max(0,100-overdueTasks*10-expiredDocs*15-expiredCerts*15-soonDocs*5-soonCerts*5);
  return {staff_id:staff.id,name:staff.full_name,score,risk_points:100-score,overdue_tasks:overdueTasks,expired_docs:expiredDocs,expired_certs:expiredCerts,soon_docs:soonDocs,soon_certs:soonCerts};
}
export async function computeStaffRiskScores(service:any,tenant:string,now=Date.now()){
  if(!tenant)throw new Error('Business scope required.');
  const scan=async(name:string,query:any={})=>{
    const rows=await readWorkflowRecords(service.entities[name],{...query,tenant_id:tenant},{sort:'id'});
    if(rows.some(r=>r.tenant_id!==tenant))throw new Error('Unverified risk evidence business.');
    return rows;
  };
  const [tasks,docs,certs,staff]=await Promise.all([scan('TodoTask',{status:{$in:PENDING}}),scan('EmployeeDocument'),scan('Certificate'),scan('StaffProfile')]);
  const rows=staff.filter(s=>s.id&&s.full_name&&['Active','On Leave'].includes(s.status)&&EMAIL_PATTERN.test(normalizeEmail(s.email))&&staff.filter(other=>normalizeEmail(other.email)===normalizeEmail(s.email)).length===1)
    .map(s=>calculateStaffRisk(s,tasks,docs,certs,auDate(now),auDate(now+30*86400000)));
  return rows.sort((a,b)=>b.risk_points-a.risk_points||a.name.localeCompare(b.name));
}
export const exceedsRiskThreshold=(row:any)=>row.risk_points>RISK_ALERT_THRESHOLD;

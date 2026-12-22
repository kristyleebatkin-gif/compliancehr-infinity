import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { BUSINESS_TIME_ZONE } from '@/lib/businessTime';

const PENDING=['Pending','Pending Approval','In Progress','Open','Overdue'];
const date = n => new Intl.DateTimeFormat('en-CA',{timeZone:BUSINESS_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(n));
const email = v => typeof v === 'string' ? v.trim().toLowerCase() : '';
const valid = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const expiry = (r,today,soon) => !['Archived','Revoked'].includes(r.status) && valid(r.expiry_date) && r.expiry_date<=soon;

export default function useStaffRisk(staff){
  const {user}=useRole();
  const tenant=user?.tenant_id||user?.data?.tenant_id, today=date(Date.now()),in30=date(Date.now()+30*86400000);
  const {data,isError,isPending}=useQuery({
    queryKey:['staff-risk-linked',tenant,user?.id,staff?.id,staff?.email,today],
    enabled:Boolean(tenant&&user?.id&&staff?.id),
    queryFn:async()=>{
      const address=email(staff.email);
      if(!/^\S+@\S+\.\S+$/.test(address)||staff.tenant_id!==tenant)throw new Error('Staff identity requires verification.');
      const profiles=await readSafetyRegister(base44.entities.StaffProfile,{},'id',['id','tenant_id','email']);
      if(profiles.filter(p=>email(p.email)===address).length!==1||!profiles.some(p=>p.id===staff.id&&email(p.email)===address))throw new Error('Staff email is not unique.');
      const [tasks,docs,certs]=await Promise.all([
        readSafetyRegister(base44.entities.TodoTask,{status:{$in:PENDING},archived:{$ne:true}},'id'),
        readSafetyRegister(base44.entities.EmployeeDocument,{employee_id:staff.id},'id'),
        readSafetyRegister(base44.entities.Certificate,{staff_id:staff.id},'id'),
      ]);
      const own=tasks.filter(t=>!t.archived&&valid(t.due_date)&&[t.assigned_email,...(Array.isArray(t.responsible_emails)?t.responsible_emails:[])].some(v=>email(v)===address));
      const overdueTasks=own.filter(t=>t.due_date<today),dueTasks=own.filter(t=>t.due_date>=today&&t.due_date<=in30);
      const matchedDocs=docs.filter(d=>d.employee_id===staff.id&&expiry(d,today,in30)),matchedCerts=certs.filter(c=>c.staff_id===staff.id&&expiry(c,today,in30));
      const expiredDocs=matchedDocs.filter(d=>d.expiry_date<today),soonDocs=matchedDocs.filter(d=>d.expiry_date>=today),expiredCerts=matchedCerts.filter(c=>c.expiry_date<today),soonCerts=matchedCerts.filter(c=>c.expiry_date>=today);
      const score=Math.max(0,100-overdueTasks.length*10-expiredDocs.length*15-expiredCerts.length*15-soonDocs.length*5-soonCerts.length*5);
      return {score,overdueTasks,dueTasks,expiredDocs,soonDocs,expiredCerts,soonCerts};
    },
  });
  if(!tenant||!staff?.id||isError)return {unavailable:true};
  return isPending?null:data;
}

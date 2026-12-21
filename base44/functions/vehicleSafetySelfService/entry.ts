import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { hasApprovedAccess } from '../../shared/roleMatrix.ts';
import { readWorkflowRecords } from '../../shared/workflowSafety.ts';
import { auDate,hours,normalizeEmail,uniqueProfile,shiftBelongsTo } from '../../shared/personalReminders.ts';
import { isVehicleCheckWindow,latestVehicleCheck,verifiedVehiclePass,validateVehicleSubmission } from '../../shared/vehicleSafety.ts';
import { approvedRecipients,profileRecipient } from '../../shared/inAppReminderSweep.ts';
const employeeRoles=['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator','Employee','Support Worker','Administration','Rostering Coordinator','Human Resources Manager','Finance & Accounts Officer'];
export default perBusiness(async function(req){
 try{
  const base=createScopedClientFromRequest(req),me=await base.auth.me(),body=await req.json().catch(()=>({})),tenant=base.businessId;
  if(!me?.id||!tenant||body.tenant_id!==tenant||(me.tenant_id||me.data?.tenant_id)!==tenant||me.account_status!=='Active'||me.access_approved!==true||!hasApprovedAccess(me)||!employeeRoles.includes(me.role))return Response.json({error:'An approved employee account in the selected business is required.'},{status:403});
  const e=base.asServiceRole.entities,now=Date.now(),today=auDate(now);
  const scan=async(name:string,q:any={})=>{
    const rows=await readWorkflowRecords(e[name],{...q,tenant_id:tenant},{sort:'id'});
    if(rows.some(r=>(r.tenant_id||r.data?.tenant_id)!==tenant))throw new Error('Business scope not verified.');
    return rows;
  };
  const [accounts,members,profiles]=await Promise.all([scan('User'),scan('TenantMembership',{status:'Active'}),scan('StaffProfile')]);
  const approved=approvedRecipients(accounts,members,tenant,today);
  const profile=uniqueProfile(profiles,normalizeEmail(me.email));
  if(!profile||profileRecipient(profile,profiles,approved,'employee')?.id!==me.id)return Response.json({error:'Your approved employee identity could not be uniquely linked. Ask rostering management to review your profile.'},{status:409});
  const shifts=(await scan('Shift',{date:{$gte:auDate(now-24*hours),$lte:auDate(now+24*hours)},staff_profile_id:profile.id})).filter(s=>shiftBelongsTo(s,profile,'worker')&&isVehicleCheckWindow(s,now));
  if(body.action==='list'){
    const checks=shifts.length?await scan('VehicleSafetyCheck',{shift_id:{$in:shifts.map(s=>s.id)},staff_user_id:me.id}):[];
    return Response.json({ok:true,staff_name:profile.full_name,shifts:shifts.map(s=>({id:s.id,date:s.date,start_time:s.start_time,end_time:s.end_time,result:verifiedVehiclePass(s,checks,me.id)?'Successful':latestVehicleCheck(s,checks,me.id)?'Review required':'No verified check'}))});
  }
  if(body.action!=='submit'||typeof body.shift_id!=='string'||typeof body.submission_id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.submission_id))return Response.json({error:'Choose a rostered shift and submit a valid inspection.'},{status:400});
  const shift=shifts.find(s=>s.id===body.shift_id);
  if(!shift)return Response.json({error:'This shift is not currently linked to your employee account or within the check window.'},{status:409});
  let fields;
  try{fields=validateVehicleSubmission(body,profile.full_name);}catch(error){return Response.json({error:error.message},{status:400});}
  const previous=await scan('VehicleSafetyCheck',{submission_id:body.submission_id,staff_user_id:me.id});
  if(previous.length===1&&previous[0].shift_id===shift.id)return Response.json({ok:true,id:previous[0].id,result:previous[0].inspection_result,existing:true});
  if(previous.length)return Response.json({error:'Submission identity is ambiguous; review before retrying.'},{status:409});
  const signed=new Date(now).toISOString(),time=new Intl.DateTimeFormat('en-GB',{timeZone:'Australia/Brisbane',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));
  const saved=await e.VehicleSafetyCheck.create({...fields,shift_id:shift.id,staff_id:profile.id,staff_name:profile.full_name,staff_user_id:me.id,check_date:today,check_time:time,signed_at:signed,submission_id:body.submission_id,recorded_via:'worker_self_service_v1'});
  if(!saved?.id||saved.staff_user_id!==me.id||saved.shift_id!==shift.id||saved.inspection_result!==fields.inspection_result)return Response.json({error:'Check save not confirmed. Refresh the shift before retrying.'},{status:502});
  return Response.json({ok:true,id:saved.id,result:saved.inspection_result});
 }catch{return Response.json({error:'Vehicle inspection could not be verified. Do not rely on the app as permission to operate a vehicle.'},{status:503});}
});

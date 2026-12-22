import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { verifiedVehiclePass,latestVehicleCheck } from '../../shared/vehicleSafety.ts';
import { readWorkflowRecords } from '../../shared/workflowSafety.ts';
import { hasApprovedAccess } from '../../shared/roleMatrix.ts';
import { activeServiceLinks, assessServiceEvidence } from '../../shared/serviceEvidence.ts';
import { approvedRecipients } from '../../shared/inAppReminderSweep.ts';
import { auDate, hours, localTime, shiftEnd, shiftNoteTiming, uniqueProfile, shiftBelongsTo, taskDueStatus, dateValid, expiryDue, normalizeEmail, exactEmail, EMAIL_PATTERN, exactTenantIdentity, verifiedReminderMembership, reminderOrganisation } from '../../shared/personalReminders.ts';

const MANAGERS = ['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator'];
const CONFIG_ROLES = ['admin','Provider Administrator'];
const EMPLOYEE_ROLES = ['Employee','Support Worker','Team Leader','Management','Rostering Coordinator','Administration','Compliance Manager','Compliance Administrator','Human Resources Manager','Finance & Accounts Officer','Provider Administrator','admin'];
const approved = (u:any) => u?.account_status==='Active' && u.access_approved===true && hasApprovedAccess(u);
async function scan(dao:any,tenant:string,query:any={},_fields?:string[]) {
  // The server uses the pinned legacy SDK; its complete reads use positional page/offset.
  const items=await readWorkflowRecords(dao,{...query,tenant_id:tenant},{sort:'id'});
  if(items.some(row=>!exactTenantIdentity(row,tenant))) throw new Error('Reminder source business scope not confirmed.');
  return items;
}

export default perBusiness(async function(req) {
  try {
    const base44=createScopedClientFromRequest(req);
    const me=await base44.auth.me().catch(()=>null);
    const body=await req.json().catch(()=>({}));
    const tenant=base44.businessId;
    if(!me?.id || !approved(me) || !tenant || body.tenant_id!==tenant || !exactTenantIdentity(me,tenant)) return Response.json({error:'Approved account and explicit business required.'},{status:403});
    const service=base44.asServiceRole.entities;
    const now=Date.now(), today=auDate(now), soon=auDate(now+7*24*hours), from=auDate(now-30*24*hours), next=auDate(now+2*24*hours);
    const members=await scan(service.TenantMembership,tenant,{status:'Active'},['user_id','status','starts_on','ends_on']);
    if(!verifiedReminderMembership(members,me.id,tenant,today)) return Response.json({error:'Active business membership required.'},{status:403});
    const accounts=await scan(service.User,tenant,{},['email','full_name','role','account_status','access_approved','data']);
    const email=normalizeEmail(me.email);
    const accountsVerified=approvedRecipients(accounts,members,tenant,today);
    const canonical=accountsVerified.find(a=>a.id===me.id&&normalizeEmail(a.email)===email&&a.role===me.role);
    const authOrg=reminderOrganisation(me);
    if(!EMAIL_PATTERN.test(email) || !canonical||authOrg===undefined||(authOrg!==null&&authOrg!==reminderOrganisation(canonical))) return Response.json({error:'Unique registered account required. Ask an administrator to review duplicate accounts.'},{status:409});
    const managers=accountsVerified.filter(a=>MANAGERS.includes(a.role)&&typeof reminderOrganisation(a)==='string');
    const business=await scan(service.BusinessDetails,tenant,{},['shift_note_reminder_manager_ids']).catch(()=>[]);
    const config=business.length===1?business[0]:null;
    const rawConfig=Array.isArray(config?.shift_note_reminder_manager_ids)?config.shift_note_reminder_manager_ids:[];
    const configured=[...new Set(rawConfig.filter(id=>managers.some(a=>a.id===id)))];
    const configurationUnavailable=!config||!Array.isArray(config.shift_note_reminder_manager_ids)||configured.length!==rawConfig.length;
    if(body.action==='save_settings'){
      if(!CONFIG_ROLES.includes(me.role) || !config) return Response.json({error:'A provider administrator and one unambiguous business record are required.'},{status:403});
      const ids=body.manager_ids;
      if(!Array.isArray(ids)||ids.length>30||ids.some(id=>typeof id!=='string'||!managers.some(a=>a.id===id))) return Response.json({error:'Select approved management accounts within this business.'},{status:400});
      const expected=[...new Set(ids)].sort();
      const saved=await service.BusinessDetails.update(config.id,{shift_note_reminder_manager_ids:expected});
      const matches=(record:any)=>record?.id===config.id&&exactTenantIdentity(record,tenant)&&Array.isArray(record.shift_note_reminder_manager_ids)&&JSON.stringify([...record.shift_note_reminder_manager_ids].sort())===JSON.stringify(expected);
      if(!matches(saved)||!matches(await service.BusinessDetails.get(config.id).catch(()=>null))) return Response.json({error:'Settings update not confirmed. Reload before retrying.'},{status:502});
      return Response.json({ok:true});
    }
    if(body.action && body.action!=='list') return Response.json({error:'Unsupported reminder action.'},{status:400});
    const reminders:any[]=[]; const errors:string[]=[];
    const add=(id:string,title:string,message:string,href:string,priority='Info')=>reminders.push({id,title,message,href,priority});
    const run=async(name:string,fn:()=>Promise<void>)=>{try{await fn()}catch{errors.push(name)}};
    const canManage=MANAGERS.includes(me.role);
    if(canManage&&configurationUnavailable)errors.push('Shift-note escalation configuration unavailable or ambiguous');
    // Explicit assignments/invites only; no display-name routing or inferred recipients.
    await Promise.all([
      run('Tasks',async()=>{
        const tasks=await scan(service.TodoTask,tenant,{},['title','due_date','status','archived','assigned_email','responsible_emails']);
        for(const t of tasks){
          const assigned=exactEmail(t.assigned_email,email)||exactEmail(t.responsible_emails,email);
          if(!assigned) continue;
          const status=taskDueStatus(t,today,soon);
          if(status) add('task:'+t.id,status==='overdue'?'Overdue task':status==='review'?'Task awaiting review':status==='due'?'Task due soon':'Assigned task',String(t.title||'Assigned task')+(t.due_date?' · due '+t.due_date:''),'/tasks',status==='overdue'?'Critical':status==='due'?'Warning':'Info');
        }
      }),
      run('Meetings and events',async()=>{
        const [meetings,events]=await Promise.all([
          scan(service.Meeting,tenant,{date:{$gte:today,$lte:next},status:'Scheduled'},['title','date','time','attendee_emails']),
          scan(service.Event,tenant,{date:{$gte:today,$lte:next},status:'Planned'},['title','date','start_time','invited_to'])
        ]);
        for(const m of [...meetings.map(r=>({...r,kind:'meeting',time:r.time,recipients:r.attendee_emails})),...events.map(r=>({...r,kind:'event',time:r.start_time,recipients:r.invited_to}))]){
          if(!exactEmail(m.recipients,email)) continue;
          const start=localTime(m.date,m.time);
          if(start!==null && start>=now && start-now<=24*hours) add(m.kind+':'+m.id,(m.kind==='meeting'?'Meeting':'Event')+(start-now<=12*hours?' within 12 hours':' within 24 hours'),String(m.title||'Scheduled event')+' · '+m.date+' '+m.time,m.kind==='meeting'?'/meetings':'/events');
        }
      }),
      run('Employee compliance',async()=>{
        if(!EMPLOYEE_ROLES.includes(me.role)) return;
        const staff=await scan(service.StaffProfile,tenant,{},['email','full_name','status']);
        const profile=uniqueProfile(staff,email);
        if(!profile || !['Active','On Leave'].includes(profile.status)) return;
        const [docs,certs]=await Promise.all([
          scan(service.EmployeeDocument,tenant,{employee_id:profile.id,expiry_date:{$lte:soon}},['title','document_type','expiry_date','status','employee_id']),
          scan(service.Certificate,tenant,{staff_id:profile.id,expiry_date:{$lte:soon}},['module_title','expiry_date','status','staff_id'])
        ]);
        for(const d of docs.filter(r=>r.employee_id===profile.id&&expiryDue(r,today,soon))) add('doc:'+d.id,d.expiry_date<today?'Employee document expired':'Employee document renewal due',String(d.title||d.document_type||'Document')+' · '+d.expiry_date,'/my-profile?tab=documents','Warning');
        for(const c of certs.filter(r=>r.staff_id===profile.id&&expiryDue(r,today,soon))) add('cert:'+c.id,c.expiry_date<today?'Certificate expired':'Certificate renewal due',String(c.module_title||'Certificate')+' · '+c.expiry_date,'/my-profile','Warning');
      }),
      run('Appraisal reminders',async()=>{
        if(!EMPLOYEE_ROLES.includes(me.role)) return;
        const staff=await scan(service.StaffProfile,tenant,{},['email','full_name','status']);
        const profile=uniqueProfile(staff,email);
        if(!profile||!['Active','On Leave'].includes(profile.status)) return;
        const reviews=await scan(service.PerformanceReview,tenant,{staff_id:profile.id,status:{$in:['Scheduled','In Progress']},review_date:{$lte:soon}},['staff_id','staff_name','review_type','review_date','status']);
        for(const review of reviews.filter(r=>r.staff_id===profile.id&&r.staff_name===profile.full_name&&dateValid(r.review_date))) add('appraisal:'+review.id,review.review_date<today?'Performance review overdue':'Performance review due',String(review.review_type||'Review')+' · '+review.review_date,'/my-profile','Warning');
      }),
      run('Audit and compliance actions',async()=>{
        if(!EMPLOYEE_ROLES.includes(me.role))return;
        const actions=await scan(service.AuditAction,tenant,{status:{$in:['Open','In Progress']},due_date:{$lte:soon}},['allocated_email','title','status','due_date']);
        for(const action of actions.filter(a=>exactEmail(a.allocated_email,email)&&dateValid(a.due_date)))add('audit:'+action.id,action.due_date<today?'Audit action overdue':'Audit action due',String(action.title||'Assigned audit action')+' · '+action.due_date,'/compliance','Warning');
        if(['admin','Provider Administrator','Compliance Manager','Administration','Team Leader','Quality & Improvement Manager'].includes(me.role)){
          const issues=await scan(service.ComplianceIssue,tenant,{status:{$in:['Open','In Progress']},target_date:{$lt:today}},['assigned_to','issue_id','target_date','status']);
          const valid=issues.filter(i=>dateValid(i.target_date)&&i.target_date<today);
          for(const i of valid.filter(i=>exactEmail(i.assigned_to,email)))add('issue:'+i.id,'Assigned compliance issue overdue',String(i.issue_id||'Issue')+' · target '+i.target_date,'/compliance','Warning');
          if(valid.length&&['admin','Provider Administrator','Compliance Manager'].includes(me.role))add('compliance-issue-review','Overdue compliance issues require review',valid.length+' unresolved issues have passed their target date. Confirm assigned owners; no recipient is inferred from names.','/compliance','Warning');
        }
      }),
      run('Roster, vehicle and shift-note reminders',async()=>{
        if(!EMPLOYEE_ROLES.includes(me.role)&&me.role!=='Participant') return;
        const [staff,people,shifts]=await Promise.all([
          scan(service.StaffProfile,tenant,{},['email','full_name','status']),
          scan(service.ParticipantProfile,tenant,{},['email','full_name','status','admin_approved']),
          scan(service.Shift,tenant,{date:{$gte:from,$lte:next}},['staff_profile_id','participant_id','employee_name','participant_name','date','start_time','end_time','clock_in','clock_out','status','staff_confirmation','service_type'])
        ]);
        const worker=EMPLOYEE_ROLES.includes(me.role)?uniqueProfile(staff,email):null;
        const person=me.role==='Participant'?uniqueProfile(people,email):null;
        const workerProfile=worker&&['Active','On Leave'].includes(worker.status)?worker:null;
        const participantProfile=person?.admin_approved===true&&person.status==='Active'?person:null;
        const ownShifts=shifts.filter(s=>shiftBelongsTo(s,workerProfile,'worker'));
        const participantShifts=shifts.filter(s=>shiftBelongsTo(s,participantProfile,'participant'));
        const managed=!configurationUnavailable&&configured.includes(me.id);
        if(canManage){
          const ambiguous=shifts.filter(s=>['Scheduled','In Progress','Completed'].includes(s.status)&&(
            (!staff.some(p=>shiftBelongsTo(s,p,'worker')))||
            (!people.some(p=>shiftBelongsTo(s,p,'participant'))))).length;
          if(ambiguous) add('routing-review','Roster recipient review required',ambiguous+' roster records in the 30-day lookback / 2-day lookahead lack a verified profile link. Reopen the relevant shift and confirm both people before notifying.','/rostering','Warning');
          if(configurationUnavailable||!configured.length) add('shift-manager-config','Shift note escalation recipients needed','Choose approved management accounts in Notification Centre. No manager escalation is inferred.','/notifications','Warning');
        }
        for(const s of [...ownShifts,...participantShifts]){
          const start=localTime(s.date,s.start_time);
          if(s.status==='Scheduled'&&start!==null&&start>=now&&start-now<=24*hours) add('shift:'+s.id,'Upcoming shift',s.date+' · '+s.start_time+(s.end_time?'–'+s.end_time:''),participantProfile?'/my-profile':'/rostering');
        }
        const checkShifts=ownShifts.filter(s=>{const start=localTime(s.date,s.start_time);const end=shiftEnd(s);return start!==null&&end!==null&&['Scheduled','In Progress'].includes(s.status)&&start-now<=10*60000&&end>=now});
        if(checkShifts.length){
          const checks=await scan(service.VehicleSafetyCheck,tenant,{staff_id:workerProfile.id,shift_id:{$in:checkShifts.map(s=>s.id)}},['shift_id','staff_id','staff_user_id','inspection_result','safe_to_operate','signed_at']);
          for(const s of checkShifts)if(!verifiedVehiclePass(s,checks,me.id)){
            const failed=latestVehicleCheck(s,checks,me.id)?.inspection_result==='Unsuccessful';
            add('vehicle:'+s.id,failed?'Unsafe vehicle inspection — review required':'Vehicle safety check',failed?'Do not use the vehicle. Follow isolation and supervisor reporting procedures.':'If transport is required, complete the linked vehicle check before driving. No verified successful check is confirmed for '+s.date+' '+s.start_time+'.','/frontline-hub?vehicle-check=1',failed?'Critical':'Warning');
          }
        }
        const assessedShifts=managed?shifts:ownShifts;
        const timing=new Map(assessedShifts.map(s=>[s.id,shiftNoteTiming(s,now)]));
        if(assessedShifts.some(s=>timing.get(s.id)?.state==='unavailable'))errors.push('Some completed shifts have unverified end times; review roster timestamps');
        const due=assessedShifts.filter(s=>timing.get(s.id)?.state==='due'&&staff.some(p=>shiftBelongsTo(s,p,'worker'))&&people.some(p=>shiftBelongsTo(s,p,'participant')));
        if(due.length){
          const allEvents=await scan(service.ServiceEvidenceLink,tenant,{});
          const active=activeServiceLinks(allEvents);
          const relevant=active.filter(link=>due.some(s=>s.id===link.shift_id));
          const notes=await Promise.all(['ShiftNote','CommunicationEntry'].map(async (kind)=>{
            const ids=[...new Set(relevant.filter(l=>l.note_entity===kind&&l.note_id).map(l=>l.note_id))];
            if(!ids.length) return [];
            return (await scan(service[kind],tenant,{id:{$in:ids}})).map(note=>({...note,note_entity:kind}));
          }));
          const scopedNotes=notes.flat();
          const result=await assessServiceEvidence(due,scopedNotes,allEvents,tenant);
          for(const s of due){
            const status=timing.get(s.id);
            if(status?.state!=='due')continue;
            const stage=status.stage;
            const timingLabel=status.basis==='clock-out'?'actual clock-out':'scheduled end estimate (no clock-out)';
            const exact=active.find(l=>l.shift_id===s.id&&l.worker_id===s.staff_profile_id&&l.participant_id===s.participant_id);
            if(exact&&result.some(r=>r.shift_id===s.id&&r.state==='linked')) continue;
            if(shiftBelongsTo(s,workerProfile,'worker')) add('note:'+s.id,'Shift note '+(stage===15?'due after 15 minutes':stage+' hours overdue'),'No verified service-note association for '+s.date+' '+s.start_time+' · '+timingLabel+'. Complete or link the correct note; do not duplicate an existing note.','/communications',stage===48?'Critical':'Warning');
            if(managed&&stage!==15) add('note-manager:'+s.id,'Manager shift-note review: '+stage+' hours','Review outstanding note association for shift '+s.id+' · '+timingLabel+'. Confirm the actual worker, participant and existing note.','/rostering',stage===48?'Critical':'Warning');
          }
        }
      })
    ]);
    return Response.json({ok:true,checked_at:new Date(now).toISOString(),reminders:reminders.sort((a,b)=>({Critical:0,Warning:1,Info:2}[a.priority]??3)-({Critical:0,Warning:1,Info:2}[b.priority]??3)||a.id.localeCompare(b.id)),unavailable:errors,settings:CONFIG_ROLES.includes(me.role)?{can_edit:!!config,manager_ids:configured,options:managers.map(a=>({id:a.id,name:a.full_name||a.email,role:a.role}))}:null});
  } catch {
    return Response.json({error:'Personal reminders could not be verified. Retry or contact your administrator.'},{status:503});
  }
});

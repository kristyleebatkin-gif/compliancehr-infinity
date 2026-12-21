// Scoped notification-only sweeps. Scheduling/plan entitlement is independent.
// No name-based routing, outbound email, fake note completion or broad manager fanout.
import { verifiedVehiclePass,latestVehicleCheck } from './vehicleSafety.ts';
import { hasApprovedAccess } from './roleMatrix.ts';
import { readWorkflowRecords } from './workflowSafety.ts';
import { activeServiceLinks, assessServiceEvidence } from './serviceEvidence.ts';
import { auDate, hours, localTime, shiftEnd, shiftNoteStage, shiftBelongsTo, normalizeEmail, emailList, exactEmail, EMAIL_PATTERN, expiryDue, dateValid } from './personalReminders.ts';

const managerRoles=['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator'];
const employeeRoles=['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator','Employee','Support Worker','Administration','Rostering Coordinator','Human Resources Manager','Finance & Accounts Officer'];
export type ReminderMode='meeting'|'vehicle'|'shift'|'compliance'|'overdue-task'|'shift-note'|'appraisal'|'audit'|'task-expiry';
export function approvedRecipients(accounts:any[],members:any[],tenant:string,today:string){
  const counts=new Map<string,number>();
  for(const a of accounts){const email=normalizeEmail(a.email);counts.set(email,(counts.get(email)||0)+1);}
  return accounts.filter(a=>(a.tenant_id||a.data?.tenant_id)===tenant&&a.account_status==='Active'&&a.access_approved===true&&hasApprovedAccess(a)&&EMAIL_PATTERN.test(normalizeEmail(a.email))&&counts.get(normalizeEmail(a.email))===1&&members.some(m=>m.tenant_id===tenant&&m.user_id===a.id&&m.status==='Active'&&(!m.starts_on||m.starts_on<=today)&&(!m.ends_on||m.ends_on>=today)));
}
export function profileRecipient(profile:any,profiles:any[],accounts:any[],kind:'employee'|'participant'){
  if(!profile?.id||!profile.full_name||!(kind==='participant'?profile.status==='Active'&&profile.admin_approved===true:['Active','On Leave'].includes(profile.status)))return null;
  const email=normalizeEmail(profile.email);
  if(!EMAIL_PATTERN.test(email)||profiles.filter(p=>normalizeEmail(p.email)===email).length!==1)return null;
  const matches=accounts.filter(a=>normalizeEmail(a.email)===email&&(kind==='participant'?a.role==='Participant':employeeRoles.includes(a.role)));
  return matches.length===1?matches[0]:null;
}
export async function reminderSweep(base:any,mode:ReminderMode,dryRun:boolean,now=Date.now()){
  const tenant=base.businessId;
  if(!tenant)throw new Error('Business scope missing.');
  const e=base.asServiceRole.entities;
  const today=auDate(now),soon=auDate(now+7*24*hours),next=auDate(now+2*24*hours),from=auDate(now-30*24*hours);
  const scan=async(name:string,query:any={})=>{
    const rows=await readWorkflowRecords(e[name],{...query,tenant_id:tenant},{sort:'id'});
    if(rows.some(r=>(r.tenant_id||r.data?.tenant_id)!==tenant))throw new Error('Evidence was not within the selected business.');
    return rows;
  };
  const [users,members]=await Promise.all([scan('User'),scan('TenantMembership',{status:'Active'})]);
  const approved=approvedRecipients(users,members,tenant,today);
  const accountFor=(email:string)=>approved.find(a=>normalizeEmail(a.email)===email);
  const candidates:any[]=[];const keys=new Set<string>();let unmatched=0;
  const add=(account:any,entity:string,id:string,phase:string,message:string,route:string,severity='Warning')=>{
    if(!account){unmatched++;return;}
    const title='['+(['overdue-task','task-expiry','compliance'].includes(mode)&&entity==='TodoTask'?'task':mode)+' · '+phase+'] '+message;
    const key=account.id+'|'+entity+'|'+id+'|'+title;
    if(keys.has(key))return;keys.add(key);
    candidates.push({recipient_id:account.id,recipient:account.email,linked_entity_type:entity,linked_entity_id:id,message:title,type:'General',severity,action_url:route,read:false});
  };
  if(['overdue-task','compliance','task-expiry'].includes(mode)){
    const tasks=await scan('TodoTask',{due_date:{$lte:mode==='overdue-task'?today:soon}});
    for(const t of tasks.filter(t=>!t.archived&&!['Completed','Cancelled','Finalised'].includes(t.status)&&dateValid(t.due_date)&&(mode!=='overdue-task'||t.due_date<today))){
      const recipients=[...new Set([...emailList(t.assigned_email),...emailList(t.responsible_emails)])];
      if(!recipients.length)unmatched++;
      for(const email of recipients)add(accountFor(email),'TodoTask',t.id,t.due_date<today?'overdue':'due', 'Assigned task '+String(t.title||'Task')+' · '+t.due_date,'/tasks');
    }
  }
  if(mode==='meeting'){
    const meetings=await scan('Meeting',{status:'Scheduled',date:{$gte:today,$lte:next}});
    for(const m of meetings){
      const start=localTime(m.date,m.time);
      if(start===null||start<now||start-now>24*hours)continue;
      const recipients=emailList(m.attendee_emails);
      if(!recipients.length)unmatched++;
      for(const email of recipients)add(accountFor(email),'Meeting',m.id,start-now<=12*hours?'12 hours':'24 hours','Meeting '+String(m.title||'Scheduled meeting')+' · '+m.date+' '+m.time,'/meetings','Info');
    }
  }
  if(['shift','vehicle','shift-note','compliance','appraisal'].includes(mode)){
    const staff=await scan('StaffProfile');
    if(mode==='compliance'){
      const [docs,certs]=await Promise.all([scan('EmployeeDocument',{expiry_date:{$lte:soon}}),scan('Certificate',{expiry_date:{$lte:soon}})]);
      for(const d of docs.filter(d=>expiryDue(d,today,soon)))add(profileRecipient(staff.find(p=>p.id===d.employee_id),staff,approved,'employee'),'EmployeeDocument',d.id,d.expiry_date<today?'expired':'renewal due','Employee document renewal · '+d.expiry_date,'/my-profile?tab=documents');
      for(const c of certs.filter(c=>expiryDue(c,today,soon)))add(profileRecipient(staff.find(p=>p.id===c.staff_id),staff,approved,'employee'),'Certificate',c.id,c.expiry_date<today?'expired':'renewal due','Certificate renewal · '+c.expiry_date,'/my-profile');
    }else if(mode==='appraisal'){
      for(const review of await scan('PerformanceReview',{status:{$in:['Scheduled','In Progress']},review_date:{$lte:soon}})){
        const profile=staff.find(p=>p.id===review.staff_id&&p.full_name===review.staff_name);
        if(dateValid(review.review_date))add(profileRecipient(profile,staff,approved,'employee'),'PerformanceReview',review.id,review.review_date<today?'overdue':'due','Performance review · '+review.review_date,'/my-profile');
      }
    }else{
      const [people,shifts]=await Promise.all([scan('ParticipantProfile'),scan('Shift',{date:{$gte:from,$lte:next}})]);
      const worker=(s:any)=>staff.find(p=>shiftBelongsTo(s,p,'worker'));
      const participant=(s:any)=>people.find(p=>shiftBelongsTo(s,p,'participant'));
      const workerAccount=(s:any)=>profileRecipient(worker(s),staff,approved,'employee');
      if(mode==='shift'){
        for(const s of shifts){
          const start=localTime(s.date,s.start_time);
          if(s.status!=='Scheduled'||start===null||start<now||start-now>24*hours)continue;
          if(s.employee_name)add(workerAccount(s),'Shift',s.id,'24 hours','Upcoming shift · '+s.date+' '+s.start_time,'/rostering','Info');
          if(s.participant_name)add(profileRecipient(participant(s),people,approved,'participant'),'Shift',s.id,'24 hours','Upcoming support shift · '+s.date+' '+s.start_time,'/my-profile','Info');
        }
      }else if(mode==='vehicle'){
        const due=shifts.filter(s=>{const start=localTime(s.date,s.start_time),end=shiftEnd(s);return start!==null&&end!==null&&['Scheduled','In Progress'].includes(s.status)&&start-now<=10*60000&&end>=now;});
        if(due.length){
          const checks=await scan('VehicleSafetyCheck',{shift_id:{$in:due.map(s=>s.id)}});
          for(const s of due){
            const account=workerAccount(s);
            if(!verifiedVehiclePass(s,checks,account?.id)){const failed=latestVehicleCheck(s,checks,account?.id)?.inspection_result==='Unsuccessful';add(account,'Shift',s.id,'before transport',failed?'Unsafe inspection: do not use the vehicle. Follow isolation and supervisor reporting procedures.':'If transport is required, complete and review the linked vehicle safety check before driving.','/frontline-hub?vehicle-check=1',failed?'Critical':'Warning');}
          }
        }
      }else if(mode==='shift-note'){
        const due=shifts.filter(s=>shiftNoteStage(s,now)!==null);
        const business=await scan('BusinessDetails');
        const configured=business.length===1&&Array.isArray(business[0].shift_note_reminder_manager_ids)?business[0].shift_note_reminder_manager_ids:[];
        const managers=approved.filter(a=>configured.includes(a.id)&&managerRoles.includes(a.role));
        if(due.length){
          const events=await scan('ServiceEvidenceLink');
          const active=activeServiceLinks(events);
          const relevant=active.filter(l=>due.some(s=>s.id===l.shift_id));
          const notes=(await Promise.all(['ShiftNote','CommunicationEntry'].map(async kind=>{
            const ids=[...new Set(relevant.filter(l=>l.note_entity===kind&&l.note_id).map(l=>l.note_id))];
            return ids.length?(await scan(kind,{id:{$in:ids}})).map(n=>({...n,note_entity:kind})):[];
          }))).flat();
          const assessed=await assessServiceEvidence(due,notes,events,tenant);
          for(const s of due){
            if(!worker(s)||!participant(s)){unmatched++;continue;}
            const stage=shiftNoteStage(s,now);
            if(active.some(l=>l.shift_id===s.id&&l.worker_id===s.staff_profile_id&&l.participant_id===s.participant_id)&&assessed.some(r=>r.shift_id===s.id&&r.state==='linked'))continue;
            const phase=stage===15?'15 minutes':stage+' hours';
            add(workerAccount(s),'Shift',s.id,phase,'No verified shift note link · '+s.date+' '+s.start_time+'. Complete or reconcile the note in Communication.','/communications',stage===48?'Critical':'Warning');
            if(stage!==15){if(!managers.length)unmatched++;for(const manager of managers)add(manager,'Shift',s.id,'manager '+phase,'Review unconfirmed shift-note association · '+s.date+' '+s.start_time,'/rostering',stage===48?'Critical':'Warning');}
          }
        }
      }
    }
  }
  if(mode==='audit'){
    for(const a of await scan('AuditAction',{status:{$in:['Open','In Progress']},due_date:{$lte:soon}}))if(dateValid(a.due_date))add(accountFor(normalizeEmail(a.allocated_email)),'AuditAction',a.id,a.due_date<today?'overdue':'due','Assigned audit action · '+a.due_date,'/compliance');
  }
  let created=0,existing=0,failed=0;
  if(!dryRun){
    for(const c of candidates){
      try{
        const found=await scan('Notification',{recipient_id:c.recipient_id,linked_entity_type:c.linked_entity_type,linked_entity_id:c.linked_entity_id,message:c.message});
        if(found.length){existing++;continue;}
        const saved=await e.Notification.create(c);
        if(!saved?.id||saved.recipient_id!==c.recipient_id)throw new Error('Notification receipt unconfirmed.');
        created++;
      }catch{failed++;}
    }
  }
  return {ok:failed===0&&unmatched===0,dry_run:dryRun,mode,eligible:candidates.length,created,existing,failed,unmatched,delivery:'in-app notification only; no outbound email or scheduling entitlement implied'};
}

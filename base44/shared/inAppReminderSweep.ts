// Scoped notification-only sweeps. Scheduling/plan entitlement is independent.
// No name-based routing, outbound email, fake note completion or broad manager fanout.
import { verifiedVehiclePass,latestVehicleCheck } from './vehicleSafety.ts';
import { hasApprovedAccess } from './roleMatrix.ts';
import { readWorkflowRecords } from './workflowSafety.ts';
import { activeServiceLinks, assessServiceEvidence } from './serviceEvidence.ts';
import { auDate, hours, localTime, shiftEnd, shiftNoteTiming, shiftBelongsTo, normalizeEmail, emailList, exactEmail, EMAIL_PATTERN, expiryDue, dateValid, exactTenantIdentity, verifiedReminderMembership, reminderOrganisation } from './personalReminders.ts';

const managerRoles=['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator'];
const employeeRoles=['admin','Provider Administrator','Management','Team Leader','Compliance Manager','Compliance Administrator','Employee','Support Worker','Administration','Rostering Coordinator','Human Resources Manager','Finance & Accounts Officer'];
export type ReminderMode='meeting'|'vehicle'|'shift'|'compliance'|'overdue-task'|'shift-note'|'appraisal'|'audit'|'task-expiry';
export function approvedRecipients(accounts:any[],members:any[],tenant:string,today:string){
  const counts=new Map<string,number>(),ids=new Map<string,number>();
  for(const a of accounts){
    const email=normalizeEmail(a?.email);counts.set(email,(counts.get(email)||0)+1);
    if(a?.id)ids.set(a.id,(ids.get(a.id)||0)+1);
  }
  return accounts.filter(a=>exactTenantIdentity(a,tenant)&&typeof a.id==='string'&&ids.get(a.id)===1&&a.account_status==='Active'&&a.access_approved===true&&hasApprovedAccess(a)&&EMAIL_PATTERN.test(normalizeEmail(a.email))&&counts.get(normalizeEmail(a.email))===1&&reminderOrganisation(a)!==undefined&&verifiedReminderMembership(members,a.id,tenant,today));
}
export function profileRecipient(profile:any,profiles:any[],accounts:any[],kind:'employee'|'participant'){
  if(!profile?.id||!profile.full_name||!(kind==='participant'?profile.status==='Active'&&profile.admin_approved===true:['Active','On Leave'].includes(profile.status)))return null;
  const email=normalizeEmail(profile.email);
  if(!EMAIL_PATTERN.test(email)||profiles.filter(p=>normalizeEmail(p.email)===email).length!==1||profiles.filter(p=>p.id===profile.id).length!==1)return null;
  const matches=accounts.filter(a=>normalizeEmail(a.email)===email&&(kind==='participant'?a.role==='Participant':employeeRoles.includes(a.role)));
  return matches.length===1?matches[0]:null;
}
// An account may leave its organisation blank. The verified active membership is the authoritative
// record of it, so use that. It is still never invented from the business (tenant) key.
export function recipientOrganisation(account:any,members:any[],tenant:string,today:string):string|null|undefined{
  const own=reminderOrganisation(account);
  if(own!==null||!account)return own;
  if(!verifiedReminderMembership(members,account.id,tenant,today))return null;
  const id=members.find(m=>m?.user_id===account.id&&m?.tenant_id===tenant&&m.status==='Active')?.organisation_id;
  return typeof id==='string'&&id.trim()===id&&id?id:null;
}
// Register tasks are given to job titles rather than people. Only exact, known titles are used;
// personal names are never guessed. Owner decision (Nov 2026): when nobody holds the Compliance
// Manager role, the Provider Administrators act as the Compliance Manager recipients.
const TASK_TITLES=[...new Set([...employeeRoles,'Quality & Improvement Manager','Intake Officer','CRM & Marketing Officer'])].filter(r=>r!=='admin');
export function titleRecipients(assignedTo:any,approved:any[]):any[]{
  if(typeof assignedTo!=='string')return [];
  const found=new Map<string,any>();
  for(const title of assignedTo.split(',').map(v=>v.trim()).filter(v=>TASK_TITLES.includes(v))){
    let holders=approved.filter(a=>a.role===title);
    if(!holders.length&&title==='Compliance Manager')holders=approved.filter(a=>a.role==='Provider Administrator');
    for(const a of holders)found.set(a.id,a);
  }
  return [...found.values()];
}
// A task nobody can be matched to is reported in the body for follow-up. It must not fail the run:
// repeated failures make the platform switch the whole job off and stop everybody's reminders.
export function sweepHttpStatus(r:any):number{return r.failed===0&&r.unconfirmed===0&&r.duplicates===0?200:409;}
export async function reminderSweep(base:any,mode:ReminderMode,dryRun:boolean,now=Date.now()){
  const tenant=base.businessId;
  if(typeof tenant!=='string'||!tenant||!Number.isFinite(now))throw new Error('Business scope or time missing.');
  const e=base.asServiceRole.entities;
  const today=auDate(now),soon=auDate(now+7*24*hours),next=auDate(now+2*24*hours),from=auDate(now-30*24*hours);
  const scan=async(name:string,query:any={})=>{
    const rows=await readWorkflowRecords(e[name],{...query,tenant_id:tenant},{sort:'id'});
    if(rows.some(r=>!exactTenantIdentity(r,tenant)))throw new Error('Evidence was not within the selected business.');
    return rows;
  };
  const [users,members]=await Promise.all([scan('User'),scan('TenantMembership',{status:'Active'})]);
  const approved=approvedRecipients(users,members,tenant,today);
  const accountFor=(email:string)=>approved.find(a=>normalizeEmail(a.email)===email);
  const candidates:any[]=[];const keys=new Set<string>();let unmatched=0,timingUnavailable=0,configurationIssues=0;
  const add=(account:any,entity:string,id:string,phase:string,message:string,route:string,severity='Warning')=>{
    // Organisation and tenant are distinct. Do not invent an organisation from the tenant.
    const organisation=recipientOrganisation(account,members,tenant,today);
    if(!account||typeof id!=='string'||!id||typeof organisation!=='string'){unmatched++;return;}
    const prefix='['+(['overdue-task','task-expiry','compliance'].includes(mode)&&entity==='TodoTask'?'task':mode)+' · '+phase+'] ';
    const title=prefix+message;
    const stagePrefix=mode==='shift-note'?prefix:null;
    const key=account.id+'|'+entity+'|'+id+'|'+(stagePrefix||title);
    if(keys.has(key))return;keys.add(key);
    // The recipient's own access and alert screens compare this with their account, so it is only
    // written when the account itself carries one; membership still had to be verified above.
    const own=reminderOrganisation(account);
    candidates.push({stagePrefix,record:{tenant_id:tenant,...(own?{organisation_id:own}:{}),recipient_id:account.id,recipient:account.email,linked_entity_type:entity,linked_entity_id:id,message:title,type:'General',severity,action_url:route,read:false}});
  };
  if(['overdue-task','compliance','task-expiry'].includes(mode)){
    const tasks=await scan('TodoTask',{due_date:{$lte:mode==='overdue-task'?today:soon}});
    for(const t of tasks.filter(t=>!t.archived&&!['Completed','Cancelled','Finalised'].includes(t.status)&&dateValid(t.due_date)&&(mode!=='overdue-task'||t.due_date<today))){
      const recipients=[...new Set([...emailList(t.assigned_email),...emailList(t.responsible_emails)])];
      const accounts=recipients.length?recipients.map(accountFor):titleRecipients(t.assigned_to,approved);
      if(!accounts.length)unmatched++;
      for(const account of accounts)add(account,'TodoTask',t.id,t.due_date<today?'overdue':'due', 'Assigned task '+String(t.title||'Task')+' · '+t.due_date,'/tasks');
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
        const timing=new Map(shifts.map(s=>[s.id,shiftNoteTiming(s,now)]));
        timingUnavailable=shifts.filter(s=>timing.get(s.id)?.state==='unavailable').length;
        const due=shifts.filter(s=>timing.get(s.id)?.state==='due');
        const business=await scan('BusinessDetails');
        const configured=business.length===1&&Array.isArray(business[0].shift_note_reminder_manager_ids)?business[0].shift_note_reminder_manager_ids:[];
        const eligibleManagers=approved.filter(a=>configured.includes(a.id)&&managerRoles.includes(a.role)&&typeof recipientOrganisation(a,members,tenant,today)==='string');
        const invalidConfig=business.length!==1||!Array.isArray(business[0]?.shift_note_reminder_manager_ids)||configured.some(id=>typeof id!=='string'||!eligibleManagers.some(a=>a.id===id))||new Set(configured).size!==configured.length;
        if(invalidConfig)configurationIssues++;
        const managers=invalidConfig?[]:eligibleManagers;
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
            const status=timing.get(s.id);
            if(status?.state!=='due')continue;
            const stage=status.stage;
            if(active.some(l=>l.shift_id===s.id&&l.worker_id===s.staff_profile_id&&l.participant_id===s.participant_id)&&assessed.some(r=>r.shift_id===s.id&&r.state==='linked'))continue;
            const phase=stage===15?'15 minutes':stage+' hours';
            const basis=status.basis==='clock-out'?'actual clock-out':'scheduled end estimate (no clock-out)';
            add(workerAccount(s),'Shift',s.id,phase,'No verified shift note link · '+s.date+' '+s.start_time+' · '+basis+'. Complete or reconcile the note in Communication.','/communications',stage===48?'Critical':'Warning');
            if(stage!==15){if(!managers.length)unmatched++;for(const manager of managers)add(manager,'Shift',s.id,'manager '+phase,'Review unconfirmed shift-note association · '+s.date+' '+s.start_time+' · '+basis,'/rostering',stage===48?'Critical':'Warning');}
          }
        }
      }
    }
  }
  if(mode==='audit'){
    for(const a of await scan('AuditAction',{status:{$in:['Open','In Progress']},due_date:{$lte:soon}}))if(dateValid(a.due_date))add(accountFor(normalizeEmail(a.allocated_email)),'AuditAction',a.id,a.due_date<today?'overdue':'due','Assigned audit action · '+a.due_date,'/compliance');
  }
  let created=0,existing=0,failed=0,unconfirmed=0,duplicates=0;
  // Sequential retry protection only: a read/create/read is not an atomic unique key.
  // A failed create response can mean the write committed, so report uncertainty.
  if(!dryRun){
    for(const candidate of candidates){
      const c=candidate.record,stagePrefix=candidate.stagePrefix;
      const query={recipient_id:c.recipient_id,linked_entity_type:c.linked_entity_type,linked_entity_id:c.linked_entity_id,...(!stagePrefix?{message:c.message}:{})};
      const sameStage=(row:any)=>stagePrefix?typeof row.message==='string'&&row.message.startsWith(stagePrefix):row.message===c.message;
      const sameIdentity=(row:any)=>row.tenant_id===tenant&&row.recipient_id===c.recipient_id&&row.linked_entity_type===c.linked_entity_type&&row.linked_entity_id===c.linked_entity_id;
      const verified=(row:any)=>typeof row?.id==='string'&&!!row.id&&sameIdentity(row)&&(row.organisation_id??null)===(c.organisation_id??null)&&row.type===c.type&&row.severity===c.severity&&row.action_url===c.action_url&&typeof row.read==='boolean'&&sameStage(row);
      const find=async()=>{
        const rows=await scan('Notification',query);
        if(rows.some(row=>!sameIdentity(row)||(!stagePrefix&&!sameStage(row))))throw new Error('Notification query scope not confirmed.');
        return rows.filter(sameStage);
      };
      let found;
      try{found=await find();}catch{failed++;continue;}
      if(found.length>1){duplicates++;continue;}
      if(found.length===1){if(verified(found[0]))existing++;else unconfirmed++;continue;}
      try{
        const saved=await e.Notification.create(c);
        if(!verified(saved)||saved.message!==c.message||saved.recipient!==c.recipient||saved.read!==false)throw new Error('Notification receipt unconfirmed.');
        const after=await find();
        if(after.length>1){duplicates++;continue;}
        if(after.length!==1||after[0].id!==saved.id||!verified(after[0])||after[0].message!==c.message||after[0].recipient!==c.recipient)throw new Error('Notification persistence unconfirmed.');
        created++;
      }catch{unconfirmed++;}
    }
  }
  return {ok:failed===0&&unconfirmed===0&&duplicates===0&&unmatched===0&&timingUnavailable===0&&configurationIssues===0,dry_run:dryRun,mode,eligible:candidates.length,created,existing,failed,unconfirmed,duplicates,unmatched,timing_unavailable:timingUnavailable,configuration_issues:configurationIssues,scan_window:mode==='shift-note'?{from,to:next,description:'30-day scheduled-date lookback; older shifts not assessed'}:null,delivery:'in-app notification record only; no user receipt, outbound email, scheduling entitlement or atomic exactly-once delivery implied'};
}

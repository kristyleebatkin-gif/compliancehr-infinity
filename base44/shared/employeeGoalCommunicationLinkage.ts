// Inactive, read-only migration review contract. No database, native rules,
// app entrypoint or write adapter. Only a trusted server can establish the
// completeness and reviewer-authority assertions used by this candidate.
import { calendarDate } from './reviewCycleSafety.ts';
type Row = {id:string;tenant_id?:string;data?:Record<string,unknown>;[key:string]:unknown};
type Table = {complete:boolean;rows:Row[]};
type Kind = 'accounts'|'memberships'|'staff'|'participants'|'goals'|'goalNotes'|'communications';
type SourceKind = 'Goal'|'GoalProgressNote'|'CommunicationEntry';
type SubjectKind = 'ParticipantProfile'|'StaffProfile';
type Attestation = {tenant_id:string;source:'independently-reviewed-stable-reference';record_kind:SourceKind;record_id:string;record_version:string;subject_kind:SubjectKind;subject_id:string;evidence_id:string;reviewer_id:string;verifier_id:string;goal_id?:string};
type Finding = {record_kind:string;record_id:string;reason:string};
type Candidate = {record_kind:string;record_id:string;subject_kind:SubjectKind;subject_id:string;record_version:string;goal_id?:string;author_staff_id?:string};
const keys:Kind[]=['accounts','memberships','staff','participants','goals','goalNotes','communications'];
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v)&&v!=='__unlinked__';
const stamp=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const present=(v:unknown)=>v!==null&&v!==undefined&&v!=='';
const str=(v:unknown)=>typeof v==='string'&&Boolean(v.trim());
const field=(row:Row,k:string)=>present(row[k])&&present(row.data?.[k])&&row[k]!==row.data?.[k]?undefined:present(row[k])?row[k]:row.data?.[k];
const distinct=(rows:Row[],pred:(r:Row)=>boolean)=>{const result=rows.filter(pred);return result.length===1?result[0]:undefined;};
const reviewerRoles=['Management','Provider Administrator','Compliance Manager','Compliance Administrator','Quality & Improvement Manager','Administration','admin'];
export function reconcileEmployeeLinkage(input:{tenant:string;asOf:string;source:'trusted-complete-tenant-snapshot';tables:Record<Kind,Table>;attestations:Attestation[]}) {
  if(!input||!id(input.tenant)||!calendarDate(input.asOf)||input.source!=='trusted-complete-tenant-snapshot'||!input.tables||!Array.isArray(input.attestations))return {state:'unavailable' as const,reason:'invalid_scope'};
  const {tenant,tables,attestations,asOf}=input;
  for(const k of keys) {
    const table=tables[k];
    if(table?.complete!==true||!Array.isArray(table.rows))return {state:'unavailable' as const,reason:'incomplete_snapshot',table:k};
    const seen=new Set<string>();
    for(const row of table.rows) {
      if(!row||!id(row.id)||field(row,'tenant_id')!==tenant||seen.has(row.id))return {state:'unavailable' as const,reason:'foreign_or_ambiguous_record',table:k};
      seen.add(row.id);
    }
  }
  const accounts=tables.accounts.rows, members=tables.memberships.rows, staff=tables.staff.rows, participants=tables.participants.rows;
  const goals=tables.goals.rows,notes=tables.goalNotes.rows,communications=tables.communications.rows;
  const findings:Finding[]=[],candidates:Candidate[]=[];
  const issue=(record_kind:string,row:Row,reason:string)=>findings.push({record_kind,record_id:row.id,reason});
  const activeAccount=(userId:unknown)=>{
    if(!id(userId))return undefined;
    const a=distinct(accounts,r=>r.id===userId);
    if(!a||a.account_status!=='Active'||a.access_approved!==true)return undefined;
    const m=distinct(members,r=>r.user_id===userId&&r.status==='Active');
    if(!m||m.membership_role!==a.role||
      (present(m.starts_on)&&(!calendarDate(m.starts_on)||String(m.starts_on)>asOf))||
      (present(m.ends_on)&&(!calendarDate(m.ends_on)||String(m.ends_on)<asOf)))return undefined;
    return a;
  };
  const currentReviewer=(u:unknown)=>{const a=activeAccount(u);return !!a&&reviewerRoles.includes(String(a.role));};
  const authorStaff=(userId:unknown)=>{
    const a=activeAccount(userId);
    if(!a||a.role!=='Employee')return undefined;
    const linked=field(a,'personal_staff_profile_id');
    if(!id(linked)||accounts.filter(r=>field(r,'personal_staff_profile_id')===linked).length!==1)return undefined;
    const profile=distinct(staff,r=>r.id===linked);
    return profile&&profile.status==='Active'?profile:undefined;
  };
  const byKind={Goal:goals,GoalProgressNote:notes,CommunicationEntry:communications};
  for(const link of attestations) {
    if(!link||link.tenant_id!==tenant||!['Goal','GoalProgressNote','CommunicationEntry'].includes(link.record_kind)||!id(link.record_id)||
      !byKind[link.record_kind]?.some(r=>r.id===link.record_id))return {state:'unavailable' as const,reason:'foreign_or_orphan_attestation'};
  }
  function attested(kind:SourceKind,row:Row,subjectKind:SubjectKind) {
    const links=attestations.filter(a=>a.record_kind===kind&&a.record_id===row.id);
    const a=links.length===1?links[0]:undefined;
    if(!a||a.source!=='independently-reviewed-stable-reference'||!stamp(row.updated_date)||a.record_version!==row.updated_date||
      a.subject_kind!==subjectKind||!id(a.subject_id)||!id(a.evidence_id)||a.reviewer_id===a.verifier_id||
      a.reviewer_id===row.employee_author_id||a.verifier_id===row.employee_author_id||
      !currentReviewer(a.reviewer_id)||!currentReviewer(a.verifier_id))return undefined;
    const target=distinct(subjectKind==='ParticipantProfile'?participants:staff,r=>r.id===a.subject_id);
    if(!target||target.status!=='Active'||(subjectKind==='ParticipantProfile'&&target.admin_approved!==true)||!str(target.full_name))return undefined;
    return {a,target};
  }
  function candidate(kind:string,row:Row,subjectKind:SubjectKind,subjectId:string,extra:Partial<Candidate>={}) {
    if(!stamp(row.updated_date)){issue(kind,row,'record_version_unverified');return;}
    candidates.push({record_kind:kind,record_id:row.id,subject_kind:subjectKind,subject_id:subjectId,record_version:row.updated_date,...extra});
  }
  for(const row of goals) {
    const match=attested('Goal',row,'ParticipantProfile');
    if(!match){issue('Goal',row,'stable_reviewed_participant_link_required');continue;}
    if(row.participant_name!==match.target.full_name){issue('Goal',row,'display_label_conflict');continue;}
    candidate('Goal',row,'ParticipantProfile',match.target.id);
  }
  const goalCandidate=(goalId:unknown)=>candidates.find(x=>x.record_kind==='Goal'&&x.record_id===goalId);
  for(const row of notes) {
    const parent=goalCandidate(row.goal_id);
    const match=attested('GoalProgressNote',row,'ParticipantProfile');
    const target=match?.target;
    if(!match||!parent||!target||match.a.goal_id!==row.goal_id||target.id!==parent.subject_id||row.participant_name!==target.full_name){issue('GoalProgressNote',row,'parent_goal_link_unverified');continue;}
    if(present(row.participant_user_id)){
      const account=activeAccount(row.participant_user_id);
      if(!account||account.role!=='Participant'||field(account,'personal_participant_profile_id')!==target.id||
        accounts.filter(r=>field(r,'personal_participant_profile_id')===target.id).length!==1){issue('GoalProgressNote',row,'participant_account_conflict');continue;}
    }
    // Independent note evidence supports only this parent/subject candidate, not a source communication link.
    candidate('GoalProgressNote',row,'ParticipantProfile',target.id,{goal_id:parent.record_id});
  }
  for(const row of communications) {
    if(row.entry_kind!=='Shift Note'&&row.entry_kind!=='Employee Log'&&!(row.entry_kind==='Team Banter'&&row.note_type==='Shoutout')){
      if(present(row.recipient_emails)||present(row.recipients_json))issue('CommunicationEntry',row,'stable_recipient_binding_unverified');
      continue;
    }
    const author=authorStaff(row.employee_author_id);
    if(!author){issue('CommunicationEntry',row,'author_staff_link_unverified');continue;}
    const kind:SubjectKind=row.person_type==='Participant'?'ParticipantProfile':'StaffProfile';
    if(row.person_type!=='Participant'&&row.person_type!=='Employee'){issue('CommunicationEntry',row,'subject_kind_unverified');continue;}
    const match=attested('CommunicationEntry',row,kind);
    if(!match){issue('CommunicationEntry',row,'stable_reviewed_subject_link_required');continue;}
    if(row.person_name!==match.target.full_name){issue('CommunicationEntry',row,'display_label_conflict');continue;}
    if((row.entry_kind==='Employee Log'&&(kind!=='StaffProfile'||match.target.id!==author.id))||(row.entry_kind==='Shift Note'&&kind==='StaffProfile'&&match.target.id!==author.id)){issue('CommunicationEntry',row,'own_log_identity_conflict');continue;}
    if(row.entry_kind==='Team Banter'&&kind!=='StaffProfile'){issue('CommunicationEntry',row,'shoutout_identity_conflict');continue;}
    let goal_id:string|undefined;
    if(present(row.goal)||present(match.a.goal_id)){
      const parent=goalCandidate(match.a.goal_id),goal=distinct(goals,r=>r.id===match.a.goal_id);
      if(kind!=='ParticipantProfile'||!parent||parent.subject_id!==match.target.id||!goal||row.goal!==goal.goal){issue('CommunicationEntry',row,'goal_lineage_unverified');continue;}
      goal_id=parent.record_id;
    }
    candidate('CommunicationEntry',row,kind,match.target.id,{author_staff_id:author.id,...(goal_id?{goal_id}:{})});
  }
  // Internal stable IDs and reason codes only; no record text, names, email,
  // direct writes, permission decisions or migration authorization.
  return {state:findings.length?'review_required' as const:'candidate_snapshot_checked' as const,candidates,findings,writeAuthorized:false as const};
}

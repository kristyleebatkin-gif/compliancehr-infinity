// Evidence observation only. Not assignment-specific compliance or proof of
// practical competency, issuer verification, native access, or completeness.
import {SHARED_MASTER_TENANT_ID} from './tenantClassification.js';
import {BUSINESS_TIME_ZONE} from './businessTime.js';

export const TRAINING_COVERAGE_ROLES=Object.freeze(['admin','Provider Administrator','Compliance Manager','Administration']);
const present=v=>v!==undefined&&v!==null&&v!=='';
const stable=v=>typeof v==='string'&&v.length>0&&v.trim()===v;
const literalText=v=>typeof v==='string'&&v.trim().length>0;
const dateOnly=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function coverageBusinessDate(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:BUSINESS_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const p=type=>parts.find(v=>v.type===type)?.value;
 return p('year')+'-'+p('month')+'-'+p('day');
}
const rowTenant=row=>{
 const a=row?.tenant_id,b=row?.data?.tenant_id;
 if((a!=null&&!stable(a))||(b!=null&&!stable(b))||(a!=null&&b!=null&&a!==b))return null;
 return a??b??null;
};
function rowsFor(rows,allowedTenants,predicate=()=>true){
 if(!Array.isArray(rows)||rows.some(r=>!stable(r?.id)||!allowedTenants.includes(rowTenant(r))||!predicate(r))||
    new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('Training coverage source rows could not be verified.');
 return rows;
}
const linkedStaff=(row,family,staff)=>{
 // employee_id and staff_id are the schema's stable staff-profile reference.
 // learner_id alone can be a user-account ID; never guess its relationship.
 const id=family==='completion'?row.employee_id:row.staff_id;
 if(!stable(id)||!staff.has(id))return null;
 for(const key of ['employee_id','staff_id','learner_id']){
  if(present(row[key])&&row[key]!==id)return null;
 }
 if(family==='completion'&&row.learner_type!=='Employee')return null;
 return id;
};
const pairStatus=(evidence,today)=>{
 // Pending/revoked records are explicit unresolved/adverse observations, not
 // grounds to assume a different record supersedes them.
 if(evidence.some(e=>e.status==='Revoked'))return 'revoked';
 if(evidence.some(e=>e.status==='Pending Verification'||!e.dateValid||
   !(e.family==='completion'?['Completed','Archived']:['Current','Expiring Soon','Expired','Revoked','Pending Verification']).includes(e.status)))return 'unconfirmed';
 const sorted=[...evidence].sort((a,b)=>b.recordDate.localeCompare(a.recordDate));
 const item=sorted[0];
 if(sorted.length>1&&sorted[1].recordDate===item.recordDate)return 'unconfirmed';
 if(item.status==='Expired')return 'expired';
 const positive=item.family==='completion'?item.status==='Completed':['Current','Expiring Soon'].includes(item.status);
 if(!positive||!item.expiryValid||!item.evidenceFields)return 'unconfirmed';
 return item.expiryDate<today?'expired':'current';
};
const incr=(map,k)=>map.set(k,(map.get(k)||0)+1);
export function calculateTrainingCoverage({tenant,staff,modules,completions,certificates,today}){
 if(!stable(tenant)||tenant===SHARED_MASTER_TENANT_ID||!dateOnly(today))throw new Error('Training coverage scope or date is unavailable.');
 const staffRows=rowsFor(staff,[tenant],r=>r.status==='Active');
 const moduleRows=rowsFor(modules,[tenant,SHARED_MASTER_TENANT_ID],r=>r.status==='Active');
 const completedRows=rowsFor(completions,[tenant]);
 const certificateRows=rowsFor(certificates,[tenant]);
 const staffById=new Map(staffRows.map(r=>[r.id,r])),moduleById=new Map(moduleRows.map(r=>[r.id,r]));
 const groups=new Map();let unlinkedRecords=0;
 for(const [family,rows] of [['completion',completedRows],['certificate',certificateRows]]){
  for(const row of rows){
   const staffId=linkedStaff(row,family,staffById);
   if(!staffId||!stable(row.training_module_id)||!moduleById.has(row.training_module_id)){
    unlinkedRecords++;continue;
   }
   const moduleId=row.training_module_id,pairKey=JSON.stringify([staffId,moduleId]);
   const recordDate=family==='completion'?row.completed_date:row.issue_date;
   const expiryDate=row.expiry_date;
   const dateValid=dateOnly(recordDate)&&recordDate<=today;
   const expiryValid=dateValid&&dateOnly(expiryDate)&&expiryDate>=recordDate;
   const evidenceFields=family==='completion'||(literalText(row.certificate_number)&&literalText(row.issued_by));
   const group=groups.get(pairKey)||{key:pairKey,staffId,moduleId,evidence:[]};
   group.evidence.push({recordDate,expiryDate,dateValid,expiryValid,evidenceFields,status:row.status,family});groups.set(pairKey,group);
  }
 }
 const currentPairs=[],expiredPairs=[],unverifiedPairs=[],revokedPairs=[],byModule=new Map();
 for(const group of groups.values()){
  const status=pairStatus(group.evidence,today);
  const pair={key:group.key,staffId:group.staffId,moduleId:group.moduleId,
    staffName:literalText(staffById.get(group.staffId).full_name)?staffById.get(group.staffId).full_name:'Staff member',
    moduleTitle:literalText(moduleById.get(group.moduleId).title)?moduleById.get(group.moduleId).title:'Untitled module'};
  if(status==='revoked'){revokedPairs.push(pair);continue;}
  if(status==='unconfirmed'){unverifiedPairs.push(pair);continue;}
  if(status==='expired'){expiredPairs.push(pair);continue;}
  const latest=group.evidence.reduce((a,b)=>a.recordDate>b.recordDate?a:b);
  const days=(Date.parse(latest.expiryDate+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  currentPairs.push({...pair,expiry_date:latest.expiryDate,days});
  incr(byModule,group.moduleId);
 }
 const staffCount=staffRows.length,moduleCount=moduleRows.length,possible=staffCount*moduleCount;
 const readiness=possible?currentPairs.length/possible*100:null;
 return {staffCount,moduleCount,readiness,currentPairs,expiredPairs,unverifiedPairs,revokedPairs,unlinkedRecords,
  expiring:currentPairs.filter(p=>p.days<=60).sort((a,b)=>a.days-b.days),
  moduleProgress:moduleRows.map(m=>{
   const done=byModule.get(m.id)||0;
   return {id:m.id,title:literalText(m.title)?m.title:'Untitled module',done,pct:staffCount?done/staffCount*100:0,shared:rowTenant(m)===SHARED_MASTER_TENANT_ID};
  }).sort((a,b)=>b.pct-a.pct||a.title.localeCompare(b.title))};
}

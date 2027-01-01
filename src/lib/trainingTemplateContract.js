import {readTrainingPackage,TRAINING_PACKAGE_PREFIX,TRAINING_PACKAGE_SECTIONS} from './trainingPackage.js';
export const TEMPLATE_READ_ROLES=['admin','Provider Administrator','Compliance Manager','Administration','Team Leader','Support Worker','Finance & Accounts Officer','Human Resources Manager','Rostering Coordinator','Quality & Improvement Manager','CRM & Marketing Officer','Intake Officer','Volunteer'];
export const TEMPLATE_AUTHOR_ROLES=TEMPLATE_READ_ROLES.slice(0,4);
export const TEMPLATE_TARGET_ROLES=['Support Worker','Team Leader','Compliance Manager','Administration','Management'];
export const TEMPLATE_FIELDS=['name','role','description','module_titles'];
const text=v=>typeof v==='string';
const nonblank=v=>text(v)&&v.trim().length>0;
export function checkedTrainingTemplates(rows,tenant){
 if(!Array.isArray(rows)||!nonblank(tenant)||tenant==='shared')throw new Error('Template scope unavailable.');
 const ids=new Set();
 for(const row of rows){
  if(!row||!nonblank(row.id)||ids.has(row.id)||![tenant,'shared'].includes(row.tenant_id)||!nonblank(row.name)||
     (row.role!=null&&!TEMPLATE_TARGET_ROLES.includes(row.role))||(row.description!=null&&!text(row.description))||(row.module_titles!=null&&!text(row.module_titles)))throw new Error('Training template records could not be confirmed.');
  ids.add(row.id);
 }
 return rows;
}
export function localDraftPayload(form,actor){
 if(!nonblank(actor)||!nonblank(form.name)||!TEMPLATE_TARGET_ROLES.includes(form.role)||!text(form.summary)||!text(form.revision)||!form.sections||typeof form.sections!=='object')throw new Error('Invalid draft content.');
 const sections=Object.fromEntries(TRAINING_PACKAGE_SECTIONS.map(([key])=>[key,text(form.sections[key])?form.sections[key]:'']));
 const draft={version:1,name:form.name.trim(),role:form.role,summary:form.summary,revision:form.revision||'1.0',
   status:'Draft',reviewer:'',reviewedDate:'',reviewDate:'',sections,authorId:actor,savedAt:new Date().toISOString()};
 return {name:draft.name,role:draft.role,description:TRAINING_PACKAGE_PREFIX+JSON.stringify(draft),module_titles:draft.name};
}
export function canEditLocalTrainingDraft(template,tenant){
 return !!template&&template.tenant_id===tenant&&tenant!=='shared'&&readTrainingPackage(template.description)?.status==='Draft';
}
export function matchesTrainingTemplate(row,expected,tenant,id){
 return !!row&&row.tenant_id===tenant&&row.id===id&&TEMPLATE_FIELDS.every(k=>(row[k]??'')===(expected[k]??''));
}

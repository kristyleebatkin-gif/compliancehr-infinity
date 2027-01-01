import React, {useState,useEffect,useCallback,useRef} from 'react';
import {base44,getClientTenantContext} from '@/api/base44Client';
import {useRole} from '@/lib/useRole';
import {approvedClientScope,sameClientScope} from '@/lib/clientScopedEntities';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter} from '@/components/ui/dialog';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Plus,GraduationCap,Loader2} from 'lucide-react';
import {fetchAllRecords} from '@/lib/csvExport';
import TrainingPackageEditor from '@/components/training/TrainingPackageEditor';
import {readTrainingPackage,trainingTemplateSummary,TRAINING_PACKAGE_PREFIX} from '@/lib/trainingPackage';
import {LMS_MODULES,LMS_GROUPS} from '@/lib/lmsCurriculum';
import {TEMPLATE_READ_ROLES,TEMPLATE_AUTHOR_ROLES,TEMPLATE_TARGET_ROLES as ROLES,TEMPLATE_FIELDS,checkedTrainingTemplates,canEditLocalTrainingDraft,matchesTrainingTemplate} from '@/lib/trainingTemplateContract';
const blank=()=>({name:'',role:'Support Worker',description:'',selected:[]});

export default function TrainingTemplates(){
 const {user,can}=useRole();
 const scope=approvedClientScope(getClientTenantContext(),user);
 if(!scope||scope.tenant==='shared'||!can('training')||!TEMPLATE_READ_ROLES.includes(user?.role))return <p role="alert" className="text-sm">Authorised training-template access is required.</p>;
 return <ScopedTrainingTemplates key={scope.key} scope={scope} canAuthor={TEMPLATE_AUTHOR_ROLES.includes(user.role)}/>;
}
function ScopedTrainingTemplates({scope,canAuthor}){
 const [templates,setTemplates]=useState([]);
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState('');
 const [createOpen,setCreateOpen]=useState(false);
 const [form,setForm]=useState(blank);
 const [saving,setSaving]=useState(false);
 const [held,setHeld]=useState(false);
 const [notice,setNotice]=useState('');
 const lock=useRef(false),generation=useRef(0),alive=useRef(true);
 const current=useCallback(()=>alive.current&&sameClientScope(scope,getClientTenantContext()),[scope.key]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;};},[]);
 const checkActor=useCallback(async roles=>{
   if(!current())throw new Error('Account scope changed.');
   const actor=await base44.auth.me();
   if(!current()||approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key||!roles.includes(actor.role))throw new Error('Account scope changed.');
   return actor;
 },[current,scope.key]);
 const load=useCallback(async()=>{
   const ticket=++generation.current;
   setLoading(true);setLoadError('');setTemplates([]);
   try{
     await checkActor(TEMPLATE_READ_ROLES);
     const rows=await fetchAllRecords(base44.entities.TrainingTemplate,{},'id',100,['id','tenant_id','updated_date',...TEMPLATE_FIELDS]);
     await checkActor(TEMPLATE_READ_ROLES);
     if(current()&&ticket===generation.current)setTemplates(checkedTrainingTemplates(rows,scope.tenant));
   }catch{if(current()&&ticket===generation.current)setLoadError('Training templates could not be confirmed. No incomplete list or assignments are shown.');}
   finally{if(current()&&ticket===generation.current)setLoading(false);}
 },[checkActor,current,scope.tenant]);
 useEffect(()=>{load();return()=>{generation.current++;};},[load]);
 const toggleModule=title=>setForm(f=>({...f,selected:f.selected.includes(title)?f.selected.filter(t=>t!==title):[...f.selected,title]}));
 const saveDraft=async(payload,template=null)=>{
   if(!canAuthor||held||loading||loadError||lock.current||!current())throw new Error('Draft save unavailable.');
   if(!payload.name?.trim()||!ROLES.includes(payload.role)||TEMPLATE_FIELDS.some(k=>payload[k]!=null&&typeof payload[k]!=='string'))throw new Error('Invalid draft fields.');
   const packageData=readTrainingPackage(payload.description);
   if(typeof payload.description==='string'&&payload.description.startsWith(TRAINING_PACKAGE_PREFIX)&&!packageData)throw new Error('Malformed training package.');
   if(packageData&&(packageData.status!=='Draft'||packageData.authorId!==scope.actor||packageData.reviewer||packageData.reviewedDate||packageData.reviewDate))throw new Error('Review metadata cannot be asserted here.');
   if(template&&!canEditLocalTrainingDraft(template,scope.tenant))throw new Error('Shared or historical packages cannot be overwritten.');
   lock.current=true;setSaving(true);setNotice('');
   const ticket=generation.current;
   let attempted=false;
   try{
     await checkActor(TEMPLATE_AUTHOR_ROLES);
     if(template){
       const original=await base44.entities.TrainingTemplate.get(template.id);
       if(!canEditLocalTrainingDraft(original,scope.tenant)||!matchesTrainingTemplate(original,template,scope.tenant,template.id)||original.updated_date!==template.updated_date)throw new Error('Template changed. Reconcile before editing.');
     }
     if(!current()||ticket!==generation.current)throw new Error('Template view changed.');
     await checkActor(TEMPLATE_AUTHOR_ROLES);
     if(!current()||ticket!==generation.current)throw new Error('Template view changed.');
     const fields=Object.fromEntries(TEMPLATE_FIELDS.map(k=>[k,payload[k]??'']));
     attempted=true;
     const receipt=template?await base44.entities.TrainingTemplate.update(template.id,fields):await base44.entities.TrainingTemplate.create({...fields,tenant_id:scope.tenant});
     if(!current()||ticket!==generation.current)throw new Error('Template write could not be confirmed.');
     const id=receipt?.id;
     if(typeof id!=='string'||!id||(template&&id!==template.id))throw new Error('Invalid template receipt.');
     const actual=await base44.entities.TrainingTemplate.get(id);
     if(!current()||ticket!==generation.current||!matchesTrainingTemplate(actual,fields,scope.tenant,id))throw new Error('Template readback differs.');
     setNotice('Local draft saved and matched in readback. No training assignments, completions or approvals were created.');
     setCreateOpen(false);setForm(blank());
     await load();
     return actual;
   }catch(error){
     if(current()&&attempted){setHeld(true);setNotice('Draft save could not be confirmed. Further saves are held in this view. Reconcile before reopening.');}
     throw error;
   }finally{lock.current=false;if(current())setSaving(false);}
 };
 const createTemplate=async()=>{
   if(!form.name.trim()||!form.selected.length||form.selected.some(t=>!LMS_MODULES.some(m=>m.title===t)))return;
   try{await saveDraft({name:form.name.trim(),role:form.role,description:form.description,module_titles:form.selected.join('\n')});}
   catch(error){if(current())setNotice(previous=>previous||'Draft save not confirmed. Review the form and register before retrying.');}
 };
 if(!current())return <p role="alert">Account scope changed.</p>;
 return <div className="space-y-4">
   <p className="text-sm text-muted-foreground">Browse local templates and read-only shared masters. Assigning templates and AI suggestions are held pending exact module/staff links, review authority and verified receipts. Drafts do not establish mandatory training, completion or competency.</p>
   {notice&&<p role="status" className="rounded bg-muted p-2 text-sm">{notice}</p>}
   <Button variant="outline" size="sm" disabled={loading||saving} onClick={load}>Refresh templates</Button>
   {loading?<p role="status">Loading templates…</p>:loadError?<p role="alert" className="text-destructive">{loadError}</p>:<>
      <TrainingPackageEditor templates={templates} scope={scope} canAuthor={canAuthor&&!held&&!saving} saveDraft={saveDraft}/>
      {canAuthor&&<Button size="sm" disabled={held||saving} onClick={()=>{setForm(blank());setCreateOpen(true);}}><Plus className="h-4 w-4"/>New local role draft</Button>}
      {templates.length===0?<Card><CardContent className="py-8 text-center">No templates in the observed register.</CardContent></Card>:<div className="grid gap-4 md:grid-cols-2">
       {templates.map(tpl=><Card key={tpl.id}><CardContent className="space-y-2 p-4">
         <p className="font-semibold">{tpl.name}</p>
         <div className="flex flex-wrap gap-2"><Badge variant="outline">{tpl.tenant_id==='shared'?'Shared master · read-only':'Local template'}</Badge><Badge variant="outline">{tpl.role||'Role not recorded'}</Badge></div>
         <p className="text-sm text-muted-foreground">{trainingTemplateSummary(tpl)}</p>
         <div className="flex items-center gap-1 text-xs text-muted-foreground"><GraduationCap className="h-4 w-4"/>{(tpl.module_titles||'').split('\n').filter(t=>t.trim()).length} recorded title references</div>
       </CardContent></Card>)}
      </div>}
   </>}
      <Dialog open={createOpen&&!loading&&!loadError} onOpenChange={value=>{if(!saving)setCreateOpen(value);}}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>New local role template draft</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input aria-label="Template name (e.g. New Support Worker Induction)" placeholder="Template name (e.g. New Support Worker Induction)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input aria-label="Description (optional)" placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-foreground/60">Select module titles (draft references) ({form.selected.length} chosen)</p>
            </div>
            <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-border/60 p-3">
              {LMS_GROUPS.map((g) => {
                const mods = LMS_MODULES.filter((m) => m.group === g.name);
                if (mods.length === 0) return null;
                return (
                  <div key={g.name}>
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-foreground/40">{g.name}</p>
                    <div className="space-y-1">
                      {mods.map((m) => (
                        <label key={m.number} className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={form.selected.includes(m.title)}
                            onChange={() => toggleModule(m.title)}
                            className="h-3.5 w-3.5 rounded border-input"
                          />
                          <span className="truncate">{m.title}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createTemplate} disabled={saving || held || !form.name.trim() || form.selected.length === 0}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save draft'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

 </div>;
}

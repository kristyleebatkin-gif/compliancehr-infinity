import React,{useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import StaffGoalFields from '@/components/goals/StaffGoalFields';
import {saveStaffGoal,staffGoalDraft} from '@/lib/staffGoalSafety';
import {UNCONFIRMED_WRITE} from '@/lib/workflowUiReceipts';

export default function StaffGoalForm({scope,current,record,profile,onClose,onSaved,onUncertain}){
 const [form,setForm]=useState({goal:record?.goal||'',category:record?.category||'',progress:record?.progress??0,status:record?.status||'In Progress',target_date:record?.target_date||'',support_needed:record?.support_needed||''});
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false);
 const gate=useRef(false);
 const save=async event=>{
  event.preventDefault();
  if(gate.current||uncertain)return;
  try{staffGoalDraft(form);}catch(e){setError(e.message);return;}
  gate.current=true;setSaving(true);setError('');
  try{await saveStaffGoal(base44,scope,current,profile,record,form);if(current())onSaved();}
  catch{if(current()){setUncertain(true);onUncertain();setError(UNCONFIRMED_WRITE);}}
  finally{gate.current=false;if(current())setSaving(false);}
 };
 return <Dialog open onOpenChange={open=>{if(!open&&!gate.current)onClose();}}>
  <DialogContent className="max-h-[85dvh] overflow-y-auto">
   <DialogHeader><DialogTitle>{record?'Edit staff goal':'New staff goal'}</DialogTitle></DialogHeader>
   <form className="grid gap-3" onSubmit={save}>
    <p className="text-sm font-semibold">Employee: {profile.full_name}</p>
    <fieldset disabled={saving||uncertain} className="grid gap-3"><StaffGoalFields form={form} setForm={setForm}/></fieldset>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" disabled={saving||uncertain||!form.goal.trim()}>{saving?'Checking saved record…':'Save staff goal'}</Button>
    {uncertain&&<Button variant="outline" type="button" onClick={onClose}>Close without resubmitting</Button>}
   </form>
  </DialogContent>
 </Dialog>;
}

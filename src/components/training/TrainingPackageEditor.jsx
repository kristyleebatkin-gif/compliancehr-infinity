import React, { useState, useRef } from 'react';
import { getClientTenantContext } from '@/api/base44Client';
import { sameClientScope } from '@/lib/clientScopedEntities';
import { localDraftPayload,canEditLocalTrainingDraft } from '@/lib/trainingTemplateContract';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { TRAINING_PACKAGE_SECTIONS, readTrainingPackage, trainingPackageText } from '@/lib/trainingPackage';

const fresh = () => ({
  name: '', role: 'Support Worker', summary: '', revision: '1.0', status: 'Draft',
  reviewer: '', reviewedDate: '', reviewDate: '', sections: {},
});

export default function TrainingPackageEditor({ templates = [], scope, canAuthor, saveDraft }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(fresh);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const current=()=>sameClientScope(scope,getClientTenantContext());
  const packages = templates.filter((template) => readTrainingPackage(template.description));
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const edit=(template,copy=false)=>{
    if(!canAuthor||!current())return;
    if(template&&!copy&&!canEditLocalTrainingDraft(template,scope.tenant))return;
    const data=readTrainingPackage(template?.description);
    setEditing(copy?null:template||null);
    setForm(data?{...fresh(),name:template.name+(copy?' (local draft)':''),role:template.role||'Support Worker',summary:typeof data.summary==='string'?data.summary:'',revision:copy?'1.0':String(data.revision||'1.0'),sections:{...data.sections}}:fresh());
    setOpen(true);
  };
  const save=async()=>{
    if(!canAuthor||!current()||lock.current||!form.name.trim())return;
    lock.current=true;setSaving(true);
    try{
      await saveDraft(localDraftPayload(form,scope.actor),editing);
      if(current())setOpen(false);
    }catch(error){
      if(current())toast({title:'Draft save not confirmed',description:error.message,variant:'destructive'});
    }finally{lock.current=false;if(current())setSaving(false);}
  };
  const download = (template) => {
    if(!current())return;
    const blob = new Blob([trainingPackageText(template)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = template.name.replace(/[^a-z0-9-]/gi, '-') + '-training-package.md';
    anchor.click(); URL.revokeObjectURL(url);
  };
  if(!current())return null;
  return <section className="space-y-4 rounded-2xl border border-[#C084FC] bg-[#F6F0FF] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-3xl space-y-2">
        <p className="text-base font-bold text-[#0A2B6D]">Build your own training packages</p>
        <p className="text-sm leading-6 text-[#0A2B6D]">Create reusable learner guides, session plans, knowledge checks, practical assessments and evidence requirements using your own policies. This editor does not call AI or buy external courses.</p>
        <p className="text-sm leading-6 text-[#5A00D6]">Create local drafts only; recorded historical review fields are not independently verified. Review approval and assignment are withheld. Internal learning does not replace required qualifications, the NDIS worker orientation program or participant-specific specialist training.</p>
      </div>
      {canAuthor && <Button type="button" className="min-h-[44px]" onClick={() => edit(null)}>Create training package</Button>}
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      {packages.map((template) => {
        const pack = readTrainingPackage(template.description);
        return <div key={template.id} className="space-y-3 rounded-xl border border-[#C084FC] bg-white p-4">
          <p className="text-base font-semibold text-[#0A2B6D]">{template.name}</p>
          <p className="text-sm text-[#5A00D6]">Recorded status: {String(pack.status||'Not recorded')} (unverified) · Version {String(pack.revision||'Not recorded')} · Next review: {String(pack.reviewDate||'Not set')}</p>
          <div className="flex flex-wrap gap-2">
            <span className="text-xs text-muted-foreground">{template.tenant_id==='shared'?'Shared master · read-only':'Local package'}</span>
            {canAuthor&&canEditLocalTrainingDraft(template,scope.tenant)&&<Button type="button" variant="outline" className="min-h-[44px]" onClick={()=>edit(template)}>Edit local draft</Button>}
            {canAuthor&&!canEditLocalTrainingDraft(template,scope.tenant)&&<Button type="button" variant="outline" className="min-h-[44px]" onClick={()=>edit(template,true)}>Copy to local draft</Button>}
            <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => download(template)}>Download package</Button>
          </div>
          <details><summary className="cursor-pointer py-2 text-sm font-semibold text-[#5A00D6]">Read package</summary>
            <pre className="whitespace-pre-wrap break-words text-sm leading-6 text-[#0A2B6D]">{trainingPackageText(template)}</pre>
          </details>
        </div>;
      })}
    </div>
    <details className="rounded-xl bg-white p-3"><summary className="cursor-pointer py-2 text-sm font-semibold text-[#0A2B6D]">Official training and capability references</summary>
      <ul className="space-y-2 p-3 text-sm text-[#5A00D6]">
        <li><a href="https://www.ndiscommission.gov.au/workforce/online-training-modules" target="_blank" rel="noreferrer">NDIS Commission worker training modules</a></li>
        <li><a href="https://www.ndiscommission.gov.au/workforce/training-workers/guide-for-ndis-providers/training-your-workers" target="_blank" rel="noreferrer">Training your workers and workforce capability guidance</a></li>
      </ul>
    </details>
    <Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? 'Edit local training draft' : 'Create local training draft'}</DialogTitle></DialogHeader>
        <div className="grid gap-4">
          <label className="grid gap-2 text-sm font-semibold">Package name<Input value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold">Role<select className="min-h-[44px] rounded-xl border bg-white px-3" value={form.role} onChange={(event) => update('role', event.target.value)}>
              {['Support Worker', 'Team Leader', 'Compliance Manager', 'Administration', 'Management'].map((role) => <option key={role}>{role}</option>)}
            </select></label>
            <label className="grid gap-2 text-sm font-semibold">Version<Input value={form.revision} onChange={(event) => update('revision', event.target.value)} /></label>
          </div>
          <label className="grid gap-2 text-sm font-semibold">Short description<Textarea value={form.summary} onChange={(event) => update('summary', event.target.value)} /></label>
          {TRAINING_PACKAGE_SECTIONS.map(([key, label]) => <label key={key} className="grid gap-2 text-sm font-semibold">{label}
            <Textarea rows={6} value={form.sections[key] || ''} onChange={(event) => update('sections', { ...form.sections, [key]: event.target.value })} placeholder="Add your provider-specific content, instructions, examples and source references." />
          </label>)}
          <p className="text-sm text-muted-foreground">Saved as an unapproved draft. No review status, reviewer or review dates will be carried forward. Do not include identifying participant or staff details.</p>
          <Button type="button" className="min-h-[48px]" disabled={saving || !canAuthor || !form.name.trim()} onClick={save}>{saving ? 'Saving…' : 'Save local draft'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}

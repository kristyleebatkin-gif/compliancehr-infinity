import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Download, Eye, FileImage, FileText, Loader2 } from 'lucide-react';
import { downloadFile, formatWhen } from '@/components/today/studio/studioStore';
import { useRole } from '@/lib/useRole';
import { base44 } from '@/api/base44Client';
import { studioVaultScope, sameStudioVaultScope, readStudioVaultItems, readStudioVaultDocument } from '@/components/today/studio/studioVaultRead';

const BODY_STYLES='space-y-2 text-sm leading-relaxed text-foreground [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:font-semibold [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5';

export default function StudioSavesPanel(){
 const {user}=useRole();
 const scope=studioVaultScope(user);
 return scope?<ScopedStudioSavesPanel key={JSON.stringify(scope)} scope={scope}/>:null;
}
function ScopedStudioSavesPanel({scope}){
 const current=useRef(scope);current.current=scope;
 const generation=useRef(0),active=useRef(false),actionGate=useRef(false);
 const [docs,setDocs]=useState([]),[designs,setDesigns]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false);
 const visible=token=>active.current&&token===generation.current?current.current:null;
 const valid=token=>sameStudioVaultScope(scope,visible(token));
 useEffect(()=>{
  active.current=true;const token=++generation.current;
  setLoading(true);setError('');setPreview(null);setDocs([]);setDesigns([]);
  const args={client:base44,scope,currentScope:()=>visible(token)};
  Promise.all([readStudioVaultItems({...args,kind:'document'}),readStudioVaultItems({...args,kind:'filed_design'})]).then(([documents,filed])=>{
   if(valid(token)){setDocs(documents);setDesigns(filed);}
  }).catch(()=>{if(valid(token))setError('Saved studio records could not be verified. Reopen the vault to try again.');}).finally(()=>{if(valid(token))setLoading(false);});
  return()=>{active.current=false;generation.current++;actionGate.current=false;};
 },[]);
 const checkedAction=async(doc,download=false)=>{
  if(actionGate.current||loading||error)return;
  const token=generation.current;actionGate.current=true;setBusy(true);setPreview(null);
  try{
   const fresh=await readStudioVaultDocument({client:base44,scope,currentScope:()=>visible(token),id:doc.id});
   if(!valid(token))return;
   if(JSON.stringify(fresh)!==JSON.stringify(doc))throw new Error('Record changed');
   if(download)downloadFile((fresh.title.replace(/[^\w\- ]+/g,'').trim()||'document')+'.html',fresh.html,'text/html;charset=utf-8');
   else setPreview(fresh);
  }catch{
   if(valid(token)){setDocs([]);setDesigns([]);setError('Saved studio document access could not be confirmed. Reopen the vault before exporting.');}
  }finally{
   if(valid(token)){actionGate.current=false;setBusy(false);}
  }
 };
 if(loading)return <p role="status" className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Checking studio documents…</p>;
 if(error)return <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-3 text-sm text-destructive">{error}</p>;
 if(!docs.length&&!designs.length)return null;
 return <section className="space-y-3 rounded-xl border border-border bg-card p-4">
  <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-sm font-semibold">Studio documents &amp; filed designs</h2><Badge variant="secondary">{docs.length+designs.length} checked</Badge></div>
  <p className="text-xs text-muted-foreground">Saved items in the current checked account and business. Retention dates are recorded values, not verification of retention compliance.</p>
  {!!docs.length&&<div className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Documents</h3>
   {docs.map(doc=><div key={doc.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
    <FileText className="h-4 w-4 shrink-0 text-[#0a2b6d]"/><div className="min-w-0 flex-1"><button type="button" disabled={busy} onClick={()=>checkedAction(doc)} className="text-left text-sm font-semibold text-[#0A2B6D] hover:underline">{doc.title}</button><p className="text-xs text-muted-foreground">{formatWhen(doc.savedAt||doc.updated)}{doc.retentionUntil?' · retention date '+formatWhen(doc.retentionUntil):''}</p></div>
    <Button size="sm" variant="outline" disabled={busy} onClick={()=>checkedAction(doc)}><Eye className="mr-1 h-3.5 w-3.5"/> Open</Button>
    <Button size="sm" variant="ghost" disabled={busy} onClick={()=>checkedAction(doc,true)}><Download className="mr-1 h-3.5 w-3.5"/> Download</Button>
   </div>)}
  </div>}
  {!!designs.length&&<div className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Filed designs</h3>
   <p role="status" className="text-xs text-muted-foreground">Original design images are temporarily unavailable pending verified file authorization. Saved design records are retained.</p>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{designs.map(design=><div key={design.id} className="space-y-1.5 rounded-lg border border-border p-2.5"><div className="grid h-16 place-items-center rounded-md border border-border bg-muted text-muted-foreground"><FileImage className="h-6 w-6"/></div><p className="truncate text-sm font-semibold text-[#0A2B6D]">{design.title}</p><p className="text-xs text-muted-foreground">{formatWhen(design.updated)}{design.retentionUntil?' · retention date '+formatWhen(design.retentionUntil):''}</p></div>)}</div>
  </div>}
  <Dialog open={!!preview} onOpenChange={open=>!open&&setPreview(null)}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>{preview?.title||'Document'}</DialogTitle></DialogHeader><div className={BODY_STYLES} dangerouslySetInnerHTML={{__html:preview?.html||''}}/></DialogContent></Dialog>
 </section>;
}

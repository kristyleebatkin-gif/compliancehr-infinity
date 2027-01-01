import React, { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { Button } from '@/components/ui/button';
import ParticipantRecordDetails from '@/components/documents/ParticipantRecordDetails';
import { participantDocumentContext, sameParticipantDocumentContext, readParticipantDocumentPage, readParticipantDocumentForOpen } from '@/lib/participantDocumentScope';

export default function ParticipantRecordSource({ entity, participant, documentType='', title }) {
  const {user}=useRole();
  const context=participantDocumentContext(user,participant,entity,documentType);
  if(!context)return <section className="space-y-2 rounded-xl border border-border bg-card p-3"><h3 className="text-sm font-semibold">{title}</h3><p role="alert" className="text-sm text-muted-foreground">Records unavailable: participant identity or workspace could not be confirmed.</p></section>;
  return <ScopedParticipantRecords key={JSON.stringify(context)} context={context} title={title}/>;
}
function ScopedParticipantRecords({context,title}){
 const current=useRef(null);current.current=context;
 const active=useRef(true);
 const viewScope=useRef(Symbol('participant document viewer'));
 const generation=useRef(0);
 const gate=useRef(false);
 const listing=useRef({items:[],next:null,used:[]});
 const [items,setItems]=useState([]),[cursor,setCursor]=useState(null),[loading,setLoading]=useState(true),
   [error,setError]=useState(''),[openError,setOpenError]=useState(''),[opening,setOpening]=useState('');

 const currentIs=ctx=>active.current&&sameParticipantDocumentContext(ctx,current.current);
 const load=useCallback(async(next=null)=>{
   if(gate.current)return;
   const ctx=current.current,token=++generation.current;
   gate.current=true;setLoading(true);setError('');setOpenError('');
   if(!next)listing.current={items:[],next:null,used:[]};
   const prior=listing.current;
   try{
     const page=await readParticipantDocumentPage({client:base44,context:ctx,currentContext:()=>token===generation.current&&active.current?current.current:null,
       cursor:next,previousIds:prior.items.map(row=>row.id),usedCursors:prior.used});
     if(token!==generation.current||!currentIs(ctx))return;
     listing.current={items:[...prior.items,...page.items],next:page.next,used:next?[...prior.used,next]:prior.used};
     setItems(listing.current.items);setCursor(listing.current.next);
   }catch{
     if(token===generation.current&&currentIs(ctx)){
       listing.current={items:[],next:null,used:[]};setItems([]);setCursor(null);
       setError('Records unavailable or access could not be confirmed. Refresh before using this register.');
     }
   }finally{
     if(token===generation.current){gate.current=false;if(currentIs(ctx))setLoading(false);}
   }
 },[]);
 useEffect(()=>{active.current=true;load();return()=>{active.current=false;generation.current++;gate.current=false;window.dispatchEvent(new CustomEvent('chr:close-scoped-document',{detail: viewScope.current}));};},[load]);
 const open=async(record)=>{
   if(gate.current||loading||error||openError)return;
   const ctx=current.current,token=++generation.current;
   const visible=()=>token===generation.current&&active.current?current.current:null;
   gate.current=true;setOpening(record.id);setOpenError('');
   try{
     const fresh=await readParticipantDocumentForOpen({client:base44,context:ctx,currentContext:visible,id:record.id});
     if(!visible()||!currentIs(ctx))return;
     const {openDocumentInViewer}=await import('@/lib/openDocument');
     // Structured record only: no original-file signing until storage provenance is verified.
     await openDocumentInViewer(fresh,{structuredOnly:true,viewScope:viewScope.current,verifyScope:async()=>{const checked=await readParticipantDocumentForOpen({client:base44,context:ctx,currentContext:visible,id:fresh.id});if(JSON.stringify(checked)!==JSON.stringify(fresh))throw new Error('Record changed');}});
   }catch{
     if(visible()&&currentIs(ctx)){setOpenError('Document access could not be confirmed. Refresh the register before opening it again.');setItems([]);setCursor(null);listing.current={items:[],next:null,used:[]};}
   }finally{
     if(token===generation.current){gate.current=false;if(currentIs(ctx))setOpening('');}
   }
 };
 return <section className="space-y-2 rounded-xl border border-border bg-card p-3">
    <h3 className="text-sm font-semibold">{title}</h3>
    {(error||openError)&&<div role="alert" className="space-y-1 text-sm text-destructive"><p>{error||openError}</p><Button size="sm" variant="outline" onClick={()=>load()}>Retry</Button></div>}
    {loading&&<p role="status" className="text-sm text-muted-foreground">Checking records...</p>}
    {!loading&&!error&&!openError&&!items.length&&<p className="text-xs text-muted-foreground">No matching records in the checked page.</p>}
    {!loading&&!error&&!openError&&items.map(record=><article key={record.id} className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><button type="button" disabled={!!opening} onClick={()=>open(record)} className="break-words text-left text-sm font-semibold text-[#0A2B6D] hover:text-[#0072FF] hover:underline">{record.form_type||record.form_title||record.document_type||record.entry_type||record.title||'Untitled record'}</button><p className="text-xs text-muted-foreground">{[record.completed_date||record.recorded_date||record.uploaded_date||record.submitted_date,record.completed_by||record.recorded_by||record.uploaded_by||record.submitted_by,record.status||record.review_outcome].filter(Boolean).join(' · ')}</p></div>
      <Button size="sm" variant="outline" disabled={!!opening} onClick={()=>open(record)}>{opening===record.id?'Checking...':'Open record'}</Button></div>
      {(record.answers||record.data||record.notes||record.review_notes)&&<details><summary className="cursor-pointer text-xs font-semibold text-primary">View saved content</summary><div className="mt-3"><ParticipantRecordDetails record={record}/></div></details>}
    </article>)}
    {!loading&&!error&&!openError&&cursor&&(items.length>=200||listing.current.used.length>=9)&&<p role="status" className="text-xs text-muted-foreground">Record display limit reached (200 records or 10 pages); narrow the document filter to check more records.</p>}
    {!loading&&!error&&!openError&&cursor&&items.length<200&&listing.current.used.length<9&&<Button variant="outline" size="sm" disabled={!!opening} onClick={()=>load(cursor)}>Load more records</Button>}
  </section>;
}
